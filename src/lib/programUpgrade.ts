/**
 * In-browser program upgrade (BPF Upgradeable Loader) signed by the upgrade-authority wallet —
 * the equivalent of `solana program deploy --program-id <ID>` when the authority lives in a
 * browser wallet instead of a CLI keypair.
 *
 * Flow (only 2 wallet signatures):
 *  1. Wallet signs: create buffer account (rent deposit, refunded at the end) + InitializeBuffer
 *     with a throwaway in-browser "uploader" key as buffer authority + fund the uploader with fees.
 *  2. Uploader key writes the .so in ~1 KB chunks (no wallet popups). Every round re-reads the
 *     buffer and only rewrites chunks that differ, so dropped transactions are self-healing.
 *  3. Wallet signs one tx: SetAuthority(buffer → wallet) + Upgrade (buffer rent refunded to the
 *     wallet as "spill") + return the uploader's leftover fees.
 *
 * The uploader key is kept in localStorage until the upgrade lands, so a closed tab never strands
 * the buffer deposit — it can be resumed or cancelled (rent reclaimed) from the Admin page.
 */
import type { WalletAdapterProps } from '@solana/wallet-adapter-base';
import {
    Keypair,
    PublicKey,
    SYSVAR_CLOCK_PUBKEY,
    SYSVAR_RENT_PUBKEY,
    SystemProgram,
    Transaction,
    TransactionInstruction,
    VersionedTransaction,
    type Connection,
} from '@solana/web3.js';
import { programId } from './configAddress';
import { programDataAddress } from './programStorage';

const LOADER = new PublicKey('BPFLoaderUpgradeab1e11111111111111111111111');
const PROGRAM_ID = new PublicKey(programId);
/** Buffer header: u32 tag + Option<Pubkey> (1 + 32). */
export const BUFFER_HEADER = 37;
/** Max payload that fits a 1232-byte legacy tx with 1 signer and 3 keys is ~1012 bytes. */
export const WRITE_CHUNK = 1000;
const BATCH = 24;
const MAX_ROUNDS = 6;
const FEE_PER_TX = 5000;
const SESSION_KEY = `deadbolt:upgrade-session:${programId}`;

/** The compiled build that ships with the app (contracts/target/deploy/workspace.so). */
export const BUNDLED_SO_URL = new URL('../../contracts/target/deploy/workspace.so', import.meta.url).href;

export type WalletSend = WalletAdapterProps['sendTransaction'];

export class UpgradeError extends Error {
    constructor(
        message: string,
        public logs: string[] = [],
    ) {
        super(message);
    }
}

/* ------------------------------ binary ------------------------------ */

export interface ProgramBinary {
    bytes: Uint8Array;
    sha256: string;
    source: string;
    /** ELF e_flags (u32 LE at offset 48). SIMD-0500 currently requires SBPF v3. */
    eFlags: number;
    /** Human label, e.g. "v0", "v3". */
    sbpfVersion: string;
    /** False when the cluster's loader will reject it ("sbpf_version ... not enabled"). */
    sbpfDeployable: boolean;
}

const sbpfLabel = (flags: number) => (flags === 0 ? 'v0' : flags === 0x20 ? 'legacy v2 (0x20)' : flags <= 3 ? `v${flags}` : `unknown (0x${flags.toString(16)})`);

export const readBinary = async (bytes: Uint8Array, source: string): Promise<ProgramBinary> => {
    // Every Solana program is an ELF file: 0x7F 'E' 'L' 'F'.
    if (bytes.length < 4 || bytes[0] !== 0x7f || bytes[1] !== 0x45 || bytes[2] !== 0x4c || bytes[3] !== 0x46)
        throw new Error(`${source} is not a compiled Solana program (.so ELF file)`);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const sha256 = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const eFlags = bytes.length >= 52 ? new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(48, true) : 0;
    return { bytes, sha256, source, eFlags, sbpfVersion: sbpfLabel(eFlags), sbpfDeployable: eFlags === 3 };
};

export const fetchBundledBinary = async (): Promise<ProgramBinary> => {
    const res = await fetch(BUNDLED_SO_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Couldn't load the bundled build (HTTP ${res.status})`);
    return readBinary(new Uint8Array(await res.arrayBuffer()), 'workspace.so (bundled build)');
};

export const estimateUpgradeCost = async (connection: Connection, size: number) => {
    const chunks = Math.ceil(size / WRITE_CHUNK);
    const rent = await connection.getMinimumBalanceForRentExemption(BUFFER_HEADER + size);
    // 2x headroom for retried chunks + a small floor; leftovers are returned in the final tx.
    const feeBudget = chunks * FEE_PER_TX * 2 + 2_000_000;
    return { rent, feeBudget, chunks };
};

/* ------------------------------ session ----------------------------- */

export interface UpgradeSession {
    buffer: string;
    /** Throwaway uploader secret key — only controls the buffer and its fee dust. */
    temp: number[];
    sha256: string;
    size: number;
    createdAt: number;
}

export const loadSession = (): UpgradeSession | null => {
    try {
        const raw = localStorage.getItem(SESSION_KEY);
        return raw ? (JSON.parse(raw) as UpgradeSession) : null;
    } catch {
        return null;
    }
};
const saveSession = (s: UpgradeSession) => localStorage.setItem(SESSION_KEY, JSON.stringify(s));
const clearSession = () => localStorage.removeItem(SESSION_KEY);
const uploaderOf = (s: UpgradeSession) => Keypair.fromSecretKey(Uint8Array.from(s.temp));

/* --------------------------- instructions --------------------------- */

const tag = (n: number) => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(n, 0);
    return b;
};
const w = (pubkey: PublicKey) => ({ pubkey, isSigner: false, isWritable: true });
const r = (pubkey: PublicKey) => ({ pubkey, isSigner: false, isWritable: false });
const s = (pubkey: PublicKey, isWritable = false) => ({ pubkey, isSigner: true, isWritable });

const initBufferIx = (buffer: PublicKey, authority: PublicKey) =>
    new TransactionInstruction({ programId: LOADER, keys: [w(buffer), r(authority)], data: tag(0) });

const writeIx = (buffer: PublicKey, authority: PublicKey, offset: number, bytes: Uint8Array) => {
    const data = Buffer.alloc(16 + bytes.length);
    data.writeUInt32LE(1, 0);
    data.writeUInt32LE(offset, 4);
    data.writeBigUInt64LE(BigInt(bytes.length), 8);
    data.set(bytes, 16);
    return new TransactionInstruction({ programId: LOADER, keys: [w(buffer), s(authority)], data });
};

const upgradeIx = (buffer: PublicKey, spill: PublicKey, authority: PublicKey) =>
    new TransactionInstruction({
        programId: LOADER,
        keys: [w(programDataAddress()), w(PROGRAM_ID), w(buffer), w(spill), r(SYSVAR_RENT_PUBKEY), r(SYSVAR_CLOCK_PUBKEY), s(authority)],
        data: tag(3),
    });

const setAuthorityIx = (account: PublicKey, current: PublicKey, next: PublicKey) =>
    new TransactionInstruction({ programId: LOADER, keys: [w(account), s(current), r(next)], data: tag(4) });

const closeIx = (account: PublicKey, recipient: PublicKey, authority: PublicKey) =>
    new TransactionInstruction({ programId: LOADER, keys: [w(account), w(recipient), s(authority)], data: tag(5) });

/* ------------------------------ helpers ----------------------------- */

const sendWithWallet = async (connection: Connection, send: WalletSend, tx: Transaction, feePayer: PublicKey, signers: Keypair[] = []) => {
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
    tx.feePayer = feePayer;
    tx.recentBlockhash = blockhash;
    const signature = await send(tx, connection, { signers, preflightCommitment: 'confirmed' });
    const conf = await connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, 'confirmed');
    if (conf.value.err) throw new UpgradeError(`Transaction ${signature} failed: ${JSON.stringify(conf.value.err)}`);
    return signature;
};

const waitForSignatures = async (connection: Connection, sigs: string[], timeoutMs = 30_000) => {
    const deadline = Date.now() + timeoutMs;
    let open = sigs;
    while (open.length && Date.now() < deadline) {
        await new Promise((res) => setTimeout(res, 1200));
        const { value } = await connection.getSignatureStatuses(open);
        open = open.filter((_, i) => {
            const st = value[i];
            return !st || (!st.err && st.confirmationStatus === 'processed');
        });
    }
};

/** Indexes of chunks whose on-chain bytes don't yet match the binary. */
const missingChunks = async (connection: Connection, buffer: PublicKey, bytes: Uint8Array): Promise<number[]> => {
    const info = await connection.getAccountInfo(buffer, 'confirmed');
    if (!info) throw new UpgradeError('Upload buffer not found on-chain.');
    if (!info.owner.equals(LOADER)) throw new UpgradeError('Upload buffer has the wrong owner.');
    if (info.data.length !== BUFFER_HEADER + bytes.length)
        throw new UpgradeError('The saved upload buffer belongs to a different build. Cancel it and start again.');
    const onChain = Buffer.from(info.data);
    const local = Buffer.from(bytes);
    const out: number[] = [];
    for (let i = 0, off = 0; off < bytes.length; i++, off += WRITE_CHUNK) {
        const end = Math.min(off + WRITE_CHUNK, bytes.length);
        if (!onChain.subarray(BUFFER_HEADER + off, BUFFER_HEADER + end).equals(local.subarray(off, end))) out.push(i);
    }
    return out;
};

/* ------------------------------- steps ------------------------------ */

/** Step 1 (wallet signature #1): create + fund the upload buffer. */
export const createUploadBuffer = async (
    connection: Connection,
    wallet: PublicKey,
    send: WalletSend,
    bin: ProgramBinary,
): Promise<UpgradeSession> => {
    const bufferKp = Keypair.generate();
    const uploader = Keypair.generate();
    const { rent, feeBudget } = await estimateUpgradeCost(connection, bin.bytes.length);
    const session: UpgradeSession = {
        buffer: bufferKp.publicKey.toBase58(),
        temp: Array.from(uploader.secretKey),
        sha256: bin.sha256,
        size: bin.bytes.length,
        createdAt: Date.now(),
    };
    // Persist BEFORE sending so the uploader key can never be lost while it controls a deposit.
    saveSession(session);
    const tx = new Transaction().add(
        SystemProgram.createAccount({
            fromPubkey: wallet,
            newAccountPubkey: bufferKp.publicKey,
            lamports: rent,
            space: BUFFER_HEADER + bin.bytes.length,
            programId: LOADER,
        }),
        initBufferIx(bufferKp.publicKey, uploader.publicKey),
        SystemProgram.transfer({ fromPubkey: wallet, toPubkey: uploader.publicKey, lamports: feeBudget }),
    );
    try {
        await sendWithWallet(connection, send, tx, wallet, [bufferKp]);
    } catch (e) {
        // Only forget the session if nothing landed on-chain.
        const landed = await connection.getAccountInfo(bufferKp.publicKey, 'confirmed').catch(() => null);
        if (!landed) clearSession();
        throw e;
    }
    return session;
};

export class NeedsFundsError extends Error {
    constructor(public lamports: number) {
        super('Upload fee balance is low');
    }
}

/** Step 2 (no wallet popups): write all chunks, re-verifying the buffer each round. */
export const uploadToBuffer = async (
    connection: Connection,
    session: UpgradeSession,
    bin: ProgramBinary,
    onProgress: (done: number, total: number, round: number) => void,
) => {
    const uploader = uploaderOf(session);
    const buffer = new PublicKey(session.buffer);
    const total = Math.ceil(bin.bytes.length / WRITE_CHUNK);

    for (let round = 1; round <= MAX_ROUNDS; round++) {
        const pending = await missingChunks(connection, buffer, bin.bytes);
        onProgress(total - pending.length, total, round);
        if (!pending.length) return;

        const needed = pending.length * FEE_PER_TX * 2 + 100_000;
        const bal = await connection.getBalance(uploader.publicKey, 'confirmed');
        if (bal < needed) throw new NeedsFundsError(needed - bal);

        let { blockhash } = await connection.getLatestBlockhash('confirmed');
        let refreshedAt = Date.now();
        for (let i = 0; i < pending.length; i += BATCH) {
            if (Date.now() - refreshedAt > 20_000) {
                ({ blockhash } = await connection.getLatestBlockhash('confirmed'));
                refreshedAt = Date.now();
            }
            const slice = pending.slice(i, i + BATCH);
            const sigs = await Promise.all(
                slice.map(async (idx) => {
                    const off = idx * WRITE_CHUNK;
                    const tx = new Transaction().add(writeIx(buffer, uploader.publicKey, off, bin.bytes.subarray(off, off + WRITE_CHUNK)));
                    tx.feePayer = uploader.publicKey;
                    tx.recentBlockhash = blockhash;
                    tx.sign(uploader);
                    try {
                        return await connection.sendRawTransaction(tx.serialize(), { skipPreflight: true, maxRetries: 5 });
                    } catch {
                        return null; // picked up by the next verification round
                    }
                }),
            );
            await waitForSignatures(connection, sigs.filter((x): x is string => !!x));
            onProgress(total - pending.length + Math.min(i + BATCH, pending.length), total, round);
        }
    }
    const left = await missingChunks(connection, buffer, bin.bytes);
    if (left.length) throw new UpgradeError(`${left.length} of ${total} chunks didn't land after ${MAX_ROUNDS} rounds. Press Resume upload to retry.`);
};

/** Top up the uploader's fee balance (wallet signature). */
export const fundUploader = async (connection: Connection, wallet: PublicKey, send: WalletSend, session: UpgradeSession, lamports: number) =>
    sendWithWallet(
        connection,
        send,
        new Transaction().add(SystemProgram.transfer({ fromPubkey: wallet, toPubkey: uploaderOf(session).publicKey, lamports })),
        wallet,
    );

export interface UpgradeResult {
    signature: string;
    logs: string[];
}

/** Step 3 (wallet signature #2): hand the buffer to the wallet and upgrade in one transaction. */
export const finalizeUpgrade = async (connection: Connection, wallet: PublicKey, send: WalletSend, session: UpgradeSession): Promise<UpgradeResult> => {
    const uploader = uploaderOf(session);
    const buffer = new PublicKey(session.buffer);
    const leftover = await connection.getBalance(uploader.publicKey, 'confirmed');

    const tx = new Transaction().add(setAuthorityIx(buffer, uploader.publicKey, wallet), upgradeIx(buffer, wallet, wallet));
    if (leftover > 0) tx.add(SystemProgram.transfer({ fromPubkey: uploader.publicKey, toPubkey: wallet, lamports: leftover }));

    // Simulate first so a rejection comes back with the loader's exact logs.
    const { blockhash } = await connection.getLatestBlockhash('confirmed');
    tx.feePayer = wallet;
    tx.recentBlockhash = blockhash;
    const sim = await connection.simulateTransaction(new VersionedTransaction(tx.compileMessage()), {
        sigVerify: false,
        replaceRecentBlockhash: true,
    });
    if (sim.value.err) throw new UpgradeError(`Upgrade simulation failed: ${JSON.stringify(sim.value.err)}`, sim.value.logs ?? []);

    const signature = await sendWithWallet(connection, send, tx, wallet, [uploader]);
    clearSession();
    const info = await connection
        .getTransaction(signature, { commitment: 'confirmed', maxSupportedTransactionVersion: 0 })
        .catch(() => null);
    return { signature, logs: info?.meta?.logMessages ?? sim.value.logs ?? [] };
};

/** Cancel a saved upload: close the buffer (rent back to the wallet) and return the fee dust. */
export const abandonUpload = async (connection: Connection, wallet: PublicKey, send: WalletSend): Promise<string | null> => {
    const session = loadSession();
    if (!session) return null;
    const uploader = uploaderOf(session);
    const buffer = new PublicKey(session.buffer);
    const [bufInfo, bal] = await Promise.all([connection.getAccountInfo(buffer, 'confirmed'), connection.getBalance(uploader.publicKey, 'confirmed')]);
    const tx = new Transaction();
    if (bufInfo) tx.add(closeIx(buffer, wallet, uploader.publicKey));
    if (bal > 0) tx.add(SystemProgram.transfer({ fromPubkey: uploader.publicKey, toPubkey: wallet, lamports: bal }));
    if (!tx.instructions.length) {
        clearSession();
        return null;
    }
    const sig = await sendWithWallet(connection, send, tx, wallet, [uploader]);
    clearSession();
    return sig;
};
