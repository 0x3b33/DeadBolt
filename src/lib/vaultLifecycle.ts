/**
 * V1 vault lifecycle helpers that sit alongside the main SDK:
 *  - tolerant vault discovery (one legacy/undecodable account can never break the list)
 *  - close_vault: free, owner-only full exit (100% SOL + storage rent to the safe wallet, 0% protocol fee)
 *  - destination test ping (tiny SOL transfer to safe & backup wallets before locking funds)
 */
import { AnchorProvider, Program } from '@coral-xyz/anchor';
import { TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction } from '@solana/web3.js';
import IDL from '../idl/deadboltIDL.json';
import { configAddress } from './configAddress';
import { friendlyError } from './errors';
import { fetchAllVaults, fetchVault } from './vaultDecode';
import type { DeadBoltSDK, SDKResult, VaultData, VaultWithBalance } from './deadbolt';

/** Hard per-vault SOL cap for DeadBolt V1 (MAX_VAULT_DEPOSIT_LAMPORTS in lib.rs). */
export const MAX_VAULT_DEPOSIT_LAMPORTS = 10_000_000_000;
export const MAX_VAULT_DEPOSIT_SOL = MAX_VAULT_DEPOSIT_LAMPORTS / LAMPORTS_PER_SOL;

/** Default dust amount for the destination test ping. */
export const TEST_PING_LAMPORTS = 100_000; // 0.0001 SOL

/** Vault data including the per-vault locked terms appended in the hardening upgrade. */
export type LockedVaultData = VaultData & {
    lockedAnnualFee?: { toNumber: () => number };
    lockedRescueFeeBps?: number;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const programFor = (provider: AnchorProvider) => new Program(IDL as any, provider);

/**
 * Every vault where `wallet` is owner, backup_wallet or safe_wallet (multi-role discovery),
 * decoding each account individually and skipping any that fail.
 */
export const getVaultsForWalletTolerant = async (
    provider: AnchorProvider,
    wallet: PublicKey,
): Promise<SDKResult<VaultWithBalance[]>> => {
    try {
        const program = programFor(provider);
        const conn = provider.connection;
        const cfg = new PublicKey(configAddress);
        const all = await fetchAllVaults<VaultData>(program);

        const rentCache = new Map<number, number>();
        const out: VaultWithBalance[] = [];
        for (const { publicKey, account: v, lamports, dataLength } of all) {
            if (!v.config.equals(cfg)) continue;
            if (!v.owner.equals(wallet) && !v.backupWallet.equals(wallet) && !v.safeWallet.equals(wallet)) continue;
            if (!rentCache.has(dataLength)) rentCache.set(dataLength, await conn.getMinimumBalanceForRentExemption(dataLength));
            out.push({ publicKey, account: v, spendableLamports: Math.max(0, lamports - (rentCache.get(dataLength) ?? 0)) });
        }
        return { success: true, data: out };
    } catch (error) {
        console.error('[DeadBolt]', error);
        return { success: false, error: friendlyError(error, 'Failed to fetch vaults') };
    }
};

/**
 * Owner-only free exit. Everything (SOL + storage rent) goes to the vault's immutable safe wallet,
 * never the owner. Refuses while any SPL balance remains so no tokens are stranded; empty vault
 * token accounts are passed as remaining accounts and closed too (their rent also goes to the safe wallet).
 * The program writes a ["closed", vault] tombstone so this vault ID can never be recreated.
 */
export const closeVault = async (
    provider: AnchorProvider,
    sdk: DeadBoltSDK,
    vaultAddress: PublicKey,
): Promise<SDKResult<{ signature: string }>> => {
    const owner = provider.publicKey;
    if (!owner) return { success: false, error: 'Wallet not connected' };
    try {
        const program = programFor(provider);
        const [vault, config] = await Promise.all([
            fetchVault<VaultData>(program, vaultAddress),
            sdk.getConfig(),
        ]);
        if (!config.success || !config.data) return { success: false, error: config.error };
        if (!vault.owner.equals(owner)) return { success: false, error: 'Only the vault owner can close it' };
        const partner = vault.partnerWallet ?? config.data.platformTreasury;

        const holdings = await sdk.getTokenHoldings(vaultAddress);
        if (!holdings.success) return { success: false, error: holdings.error };
        const tokenAccounts = holdings.data ?? [];
        const nonEmpty = tokenAccounts.filter((t) => t.amountRaw !== '0');
        if (nonEmpty.length)
            return {
                success: false,
                error: `This vault still holds ${nonEmpty.length} SPL token${nonEmpty.length === 1 ? '' : 's'}. Withdraw ${nonEmpty.length === 1 ? 'it' : 'them'} first, then close.`,
            };

        const signature: string = await program.methods
            .closeVault()
            .accountsPartial({
                owner,
                config: vault.config,
                vault: vaultAddress,
                safeWallet: vault.safeWallet,
                platformTreasury: config.data.platformTreasury,
                partner,
                partnerTier: PublicKey.findProgramAddressSync(
                    [Buffer.from('partner'), vault.config.toBuffer(), partner.toBuffer()],
                    program.programId,
                )[0],
                closedMarker: PublicKey.findProgramAddressSync([Buffer.from('closed'), vaultAddress.toBuffer()], program.programId)[0],
                tokenProgram: TOKEN_PROGRAM_ID,
                systemProgram: SystemProgram.programId,
            })
            .remainingAccounts(tokenAccounts.map((t) => ({ pubkey: new PublicKey(t.tokenAccount), isWritable: true, isSigner: false })))
            .rpc({ skipPreflight: true, commitment: 'confirmed' });
        const status = await provider.connection.getSignatureStatus(signature, { searchTransactionHistory: true });
        if (status.value?.err) throw new Error(`Transaction failed on-chain: ${JSON.stringify(status.value.err)}`);
        return { success: true, data: { signature } };
    } catch (error) {
        console.error('[DeadBolt]', error);
        return { success: false, error: friendlyError(error, 'Closing the vault failed') };
    }
};

export interface PingResult {
    signature: string;
    sent: { address: string; lamports: number }[];
}

/**
 * One transaction with a tiny SOL transfer to each unique destination.
 * A never-used address can't hold less than the rent-exempt minimum (~0.00089 SOL), so brand-new
 * wallets receive that minimum instead of the dust amount (otherwise the transfer would fail).
 */
export const pingDestinations = async (
    provider: AnchorProvider,
    addresses: string[],
    lamportsEach = TEST_PING_LAMPORTS,
): Promise<SDKResult<PingResult>> => {
    const from = provider.publicKey;
    if (!from) return { success: false, error: 'Wallet not connected' };
    try {
        const unique = [...new Set(addresses.map((a) => a.trim()).filter(Boolean))].map((a) => new PublicKey(a));
        if (!unique.length) return { success: false, error: 'Enter at least one destination address' };
        if (unique.some((k) => k.equals(from))) return { success: false, error: 'Destinations must differ from your connected wallet' };

        const conn = provider.connection;
        const [infos, rentMin] = await Promise.all([
            conn.getMultipleAccountsInfo(unique, 'confirmed'),
            conn.getMinimumBalanceForRentExemption(0),
        ]);
        const sent = unique.map((k, i) => ({ address: k.toBase58(), lamports: infos[i] ? lamportsEach : Math.max(lamportsEach, rentMin) }));
        const tx = new Transaction().add(
            ...sent.map((s) => SystemProgram.transfer({ fromPubkey: from, toPubkey: new PublicKey(s.address), lamports: s.lamports })),
        );
        const signature = await provider.sendAndConfirm(tx, [], { commitment: 'confirmed' });
        return { success: true, data: { signature, sent } };
    } catch (error) {
        console.error('[DeadBolt]', error);
        return { success: false, error: friendlyError(error, 'Test ping failed') };
    }
};
