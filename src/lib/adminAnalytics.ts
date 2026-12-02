import { PublicKey, type Connection } from '@solana/web3.js';
import type { ActivityEntry, DeadBoltSDK, TokenHolding } from './deadbolt';

/**
 * Admin analytics helpers — every number is derived from Solana RPC reads
 * (program accounts, token accounts, transaction logs/balances). No database, no indexer.
 */

/** Runs `fn` over `items` with a small concurrency limit (friendly to public RPC tiers). */
export const mapLimit = async <T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> => {
    const out: R[] = new Array(items.length);
    let next = 0;
    const worker = async () => {
        while (next < items.length) {
            const i = next++;
            out[i] = await fn(items[i]);
        }
    };
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
    return out;
};

/** Non-zero SPL holdings per vault PDA. */
export const fetchVaultTokens = async (sdk: DeadBoltSDK, vaults: string[]): Promise<Record<string, TokenHolding[]>> => {
    const results = await mapLimit(vaults, 4, async (v) => {
        const res = await sdk.getTokenHoldings(new PublicKey(v));
        return [v, (res.data ?? []).filter((t) => t.amountRaw !== '0')] as const;
    });
    return Object.fromEntries(results);
};

/**
 * Exact partner commission from annual fees (Year 1 + renewals): the partner wallet's lamport
 * delta in each VaultCreated / RenewalProcessed transaction. Transactions the partner signed are
 * skipped (their own deposit/gas would distort the delta). Rescue fees never reach partners.
 * Returns partner → lamports.
 */
export const fetchCreationPartnerShares = async (
    connection: Connection,
    entries: ActivityEntry[],
    partnerOfVault: Map<string, string>,
): Promise<Map<string, number>> => {
    const totals = new Map<string, number>();
    const seen = new Set<string>();
    const targets = entries.filter((e) => {
        if ((e.type !== 'VaultCreated' && e.type !== 'RenewalProcessed') || !e.vault || !partnerOfVault.has(e.vault)) return false;
        if (seen.has(e.signature)) return false;
        seen.add(e.signature);
        return true;
    });
    for (let i = 0; i < targets.length; i += 10) {
        const batch = targets.slice(i, i + 10);
        const txs = await connection.getParsedTransactions(
            batch.map((e) => e.signature),
            { maxSupportedTransactionVersion: 0, commitment: 'confirmed' },
        );
        batch.forEach((e, j) => {
            const tx = txs[j];
            const partner = partnerOfVault.get(e.vault!)!;
            if (!tx?.meta) return;
            const idx = tx.transaction.message.accountKeys.findIndex((k) => k.pubkey.toBase58() === partner);
            if (idx < 0 || tx.transaction.message.accountKeys[idx].signer) return;
            const delta = tx.meta.postBalances[idx] - tx.meta.preBalances[idx];
            if (delta > 0) totals.set(partner, (totals.get(partner) ?? 0) + delta);
        });
    }
    return totals;
};

export interface TokenLock {
    mint: string;
    raw: bigint;
    decimals: number;
    vaults: number;
}

/** Sums SPL holdings across vaults per mint (BigInt — no float drift). */
export const aggregateTokens = (byVault: Record<string, TokenHolding[]>): TokenLock[] => {
    const map = new Map<string, TokenLock>();
    for (const list of Object.values(byVault)) {
        for (const t of list) {
            const cur = map.get(t.mint) ?? { mint: t.mint, raw: 0n, decimals: t.decimals, vaults: 0 };
            cur.raw += BigInt(t.amountRaw);
            cur.vaults += 1;
            map.set(t.mint, cur);
        }
    }
    return [...map.values()].sort((a, b) => b.vaults - a.vaults);
};

/** Raw token units → human string with up to 4 fraction digits. */
export const formatRaw = (raw: bigint, decimals: number) => {
    const base = 10n ** BigInt(decimals);
    const whole = raw / base;
    const frac = decimals ? (raw % base).toString().padStart(decimals, '0').slice(0, 4).replace(/0+$/, '') : '';
    return `${whole.toLocaleString()}${frac ? `.${frac}` : ''}`;
};

/** Revenue totals from decoded events (exact lamports). */
export const summarizeRevenue = (entries: ActivityEntry[]) => {
    let yearOne = 0;
    let renewals = 0;
    let rescue = 0;
    let rescues = 0;
    for (const e of entries) {
        const fee = e.feeLamports ?? 0;
        if (e.type === 'VaultCreated') yearOne += fee;
        else if (e.type === 'RenewalProcessed') renewals += fee;
        else if (e.type === 'TriggerKillSwitch' || e.type === 'ClaimExpiredVault') {
            rescue += fee;
            rescues++;
        }
    }
    return { yearOne, renewals, rescue, rescues };
};
