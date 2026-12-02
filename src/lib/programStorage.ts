import {
    PublicKey,
    SystemProgram,
    Transaction,
    TransactionInstruction,
    TransactionMessage,
    VersionedTransaction,
    type Connection,
} from '@solana/web3.js';
import { programId } from './configAddress';
import { friendlyError } from './errors';

/**
 * Program storage helpers (BPF Upgradeable Loader). Lets the upgrade authority grow the
 * ProgramData account from the browser — the equivalent of `solana program extend` — so a
 * larger build can be upgraded in place under the same program ID.
 */
const LOADER = new PublicKey('BPFLoaderUpgradeab1e11111111111111111111111');
/** ProgramData header: u32 tag + u64 slot + Option<Pubkey> (1 + 32). */
const HEADER = 45;
const PROGRAM_ID = new PublicKey(programId);

export interface ProgramStorageInfo {
    programData: string;
    /** Bytes available for the program binary (excludes the 45-byte header). */
    dataLength: number;
    lastDeployedSlot: number;
    upgradeAuthority: string | null;
}

export const programDataAddress = () => PublicKey.findProgramAddressSync([PROGRAM_ID.toBuffer()], LOADER)[0];

export const getProgramStorage = async (connection: Connection): Promise<ProgramStorageInfo> => {
    const programData = programDataAddress();
    const info = await connection.getAccountInfo(programData, 'confirmed');
    if (!info) throw new Error('Program data account not found on this network');
    const d = Buffer.from(info.data);
    return {
        programData: programData.toBase58(),
        dataLength: d.length - HEADER,
        lastDeployedSlot: Number(d.readBigUInt64LE(4)),
        upgradeAuthority: d[12] === 1 ? new PublicKey(d.subarray(13, HEADER)).toBase58() : null,
    };
};

/** Extra rent (lamports) the payer deposits to grow ProgramData by `bytes`. */
export const extendCostLamports = async (connection: Connection, dataLength: number, bytes: number) => {
    const total = dataLength + HEADER;
    const [before, after] = await Promise.all([
        connection.getMinimumBalanceForRentExemption(total),
        connection.getMinimumBalanceForRentExemption(total + bytes),
    ]);
    return Math.max(0, after - before);
};

const extendData = (tag: number, bytes: number) => {
    const b = Buffer.alloc(8);
    b.writeUInt32LE(tag, 0);
    b.writeUInt32LE(bytes, 4);
    return b;
};

/**
 * Grows ProgramData by `bytes`. Signed by the upgrade authority (also the payer).
 * Tries ExtendProgramChecked (tag 9) first, then legacy ExtendProgram (tag 6) — whichever
 * the cluster accepts in simulation is sent to the wallet.
 */
export const extendProgramStorage = async (
    connection: Connection,
    authority: PublicKey,
    sendTransaction: (tx: Transaction, connection: Connection) => Promise<string>,
    bytes: number,
): Promise<{ success: boolean; signature?: string; error?: string }> => {
    if (!Number.isInteger(bytes) || bytes <= 0 || bytes > 4_000_000) return { success: false, error: 'Enter a byte amount between 1 and 4,000,000.' };
    try {
        const storage = await getProgramStorage(connection);
        if (storage.upgradeAuthority !== authority.toBase58())
            return { success: false, error: 'Only the program upgrade authority (deployer wallet) can expand program storage.' };

        const programData = new PublicKey(storage.programData);
        const w = (pubkey: PublicKey) => ({ pubkey, isSigner: false, isWritable: true });
        const sys = { pubkey: SystemProgram.programId, isSigner: false, isWritable: false };
        const payer = { pubkey: authority, isSigner: true, isWritable: true };
        const candidates = [
            new TransactionInstruction({
                programId: LOADER,
                keys: [w(programData), w(PROGRAM_ID), { pubkey: authority, isSigner: true, isWritable: false }, sys, payer],
                data: extendData(9, bytes),
            }),
            new TransactionInstruction({ programId: LOADER, keys: [w(programData), w(PROGRAM_ID), sys, payer], data: extendData(6, bytes) }),
        ];

        let lastErr = '';
        for (const ix of candidates) {
            const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
            const msg = new TransactionMessage({ payerKey: authority, recentBlockhash: blockhash, instructions: [ix] }).compileToV0Message();
            const sim = await connection.simulateTransaction(new VersionedTransaction(msg), { sigVerify: false, replaceRecentBlockhash: true });
            if (sim.value.err) {
                lastErr = `${JSON.stringify(sim.value.err)} ${(sim.value.logs ?? []).join(' ')}`;
                console.warn('[DeadBolt] extend variant rejected', lastErr);
                continue;
            }
            const tx = new Transaction({ feePayer: authority, blockhash, lastValidBlockHeight }).add(ix);
            const signature = await sendTransaction(tx, connection);
            const conf = await connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, 'confirmed');
            if (conf.value.err) return { success: false, error: friendlyError(JSON.stringify(conf.value.err), 'Storage expansion failed') };
            return { success: true, signature };
        }
        if (/same slot/i.test(lastErr)) return { success: false, error: 'The program was just deployed — wait a few seconds and try again.' };
        return { success: false, error: friendlyError(lastErr, 'Storage expansion failed') };
    } catch (error) {
        console.error('[DeadBolt]', error);
        return { success: false, error: friendlyError(error, 'Storage expansion failed') };
    }
};
