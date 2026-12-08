/**
 * Layout-tolerant Vault decoding.
 *
 * The hardening upgrade appended `locked_rescue_fee_bps: u16` to the END of `Vault`. Vaults written by
 * the older program (or by the live program before the upgrade lands) can be exactly full, so a plain
 * Anchor decode runs past the end of the buffer and throws — and `program.account.vault.all()` throws
 * for the whole list if ANY single vault fails. We append zero bytes before decoding instead: borsh
 * reads fields sequentially and ignores trailing bytes, so older vaults decode with the new field = 0.
 */
import { utils as anchorUtils, type Program } from '@coral-xyz/anchor';
import type { PublicKey } from '@solana/web3.js';
import IDL from '../idl/deadboltIDL.json';

const ZERO_PAD = Buffer.alloc(32);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const vaultIdl = (IDL as any).accounts?.find((a: any) => String(a.name).toLowerCase() === 'vault') as
    | { name: string; discriminator: number[] }
    | undefined;
if (!vaultIdl) throw new Error('Vault account missing from IDL');

export const VAULT_DISCRIMINATOR_B58 = anchorUtils.bytes.bs58.encode(Buffer.from(vaultIdl.discriminator));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyProgram = Program<any>;

/**
 * The account name as the program's coder knows it. Anchor camelCases the IDL inside `new Program()`,
 * so the raw IDL's "Vault" becomes "vault" — passing the raw name throws "Unknown account: Vault"
 * for EVERY vault. Always resolve the name from the program's own (converted) IDL.
 */
const coderVaultName = (program: AnyProgram): string =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ((program.idl as any).accounts ?? []).find((a: any) => String(a.name).toLowerCase() === 'vault')?.name ?? 'vault';

/** Decode raw Vault account data, tolerating older (shorter) layouts. */
export const decodeVault = <T = unknown>(program: AnyProgram, data: Buffer | Uint8Array): T =>
    program.coder.accounts.decode(coderVaultName(program), Buffer.concat([Buffer.from(data), ZERO_PAD])) as T;

/** Drop-in replacement for `program.account.vault.fetch(address)`. */
export const fetchVault = async <T = unknown>(program: AnyProgram, address: PublicKey): Promise<T> => {
    const info = await program.provider.connection.getAccountInfo(address, 'confirmed');
    if (!info) throw new Error('Account does not exist or has no data');
    return decodeVault<T>(program, info.data);
};

export interface RawVault<T> {
    publicKey: PublicKey;
    account: T;
    lamports: number;
    dataLength: number;
}

/**
 * Drop-in replacement for `program.account.vault.all()`: one getProgramAccounts call, each vault
 * decoded individually; anything still undecodable is logged and skipped, never fatal.
 */
export const fetchAllVaults = async <T = unknown>(program: AnyProgram): Promise<RawVault<T>[]> => {
    const raw = await program.provider.connection.getProgramAccounts(program.programId, {
        commitment: 'confirmed',
        filters: [{ memcmp: { offset: 0, bytes: VAULT_DISCRIMINATOR_B58 } }],
    });
    const out: RawVault<T>[] = [];
    let firstError: unknown = null;
    for (const { pubkey, account } of raw) {
        try {
            out.push({ publicKey: pubkey, account: decodeVault<T>(program, account.data), lamports: account.lamports, dataLength: account.data.length });
        } catch (e) {
            firstError ??= e;
            console.warn(`[DeadBolt] skipped undecodable vault ${pubkey.toBase58()}`, e);
        }
    }
    // Skipping one odd legacy vault is fine; skipping ALL of them is a decoder bug and must surface as an
    // error, never as a silent "No vaults here yet".
    if (raw.length > 0 && out.length === 0) {
        throw new Error(`Could not decode any of ${raw.length} vault accounts: ${firstError instanceof Error ? firstError.message : String(firstError)}`);
    }
    return out;
};
