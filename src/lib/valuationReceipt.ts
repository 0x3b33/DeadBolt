import { PublicKey, type Connection, type ParsedTransactionWithMeta, type TokenBalance } from '@solana/web3.js';
import { CLUSTER, IS_MAINNET, explorerTx, shortAddress } from './constants';
import {
    COIN_SYMBOL,
    MINT_COINS,
    NO_PRICE,
    coinHistoryUrl,
    fetchHistoricalPrice,
    formatFiat,
    type CoinId,
    type Currency,
    type PriceMap,
    type PricePoint,
} from './coingecko';

export type SweepKind = 'kill' | 'claim';

/** One asset line on the receipt (native SOL or an SPL token). */
export interface ReceiptAsset {
    /** null = native SOL */
    mint: string | null;
    symbol: string;
    coinId: CoinId | null;
    gross: number;
    fee: number;
    net: number;
    /** Transaction that moved this asset (the main sweep, or a later manual token sweep). */
    signature: string;
    price: PricePoint;
}

export interface ValuationReceipt {
    kind: SweepKind;
    vault: string;
    destination: string;
    /** Main kill-switch / claim transaction. */
    signature: string;
    /** ISO 8601, UTC */
    executedAt: string;
    /** Whether amounts were read from confirmed transactions or estimated from the pre-sweep balance. */
    amountSource: 'on-chain' | 'estimated';
    assets: ReceiptAsset[];
    /** SPL mints still sitting in the vault (not yet swept). */
    pendingMints: string[];
    cluster: string;
}

export type SymbolResolver = (mints: string[]) => Promise<Record<string, string>>;

export const receiptEventLabel = (k: SweepKind) => (k === 'kill' ? 'Emergency Kill Switch' : 'Expired Vault Claim (beneficiary release)');

export const formatUtc = (iso: string) => iso.replace('T', ' ').replace(/(\.\d+)?Z$/, ' UTC');
export const formatUnixUtc = (sec: number | null) => (sec ? formatUtc(new Date(sec * 1000).toISOString()) : 'unavailable');

export const RECEIPT_DISCLAIMER =
    'Informational valuation record generated in your browser from on-chain data. Not tax, legal or financial advice. Not stored by DeadBolt (prices are cached only in this browser so the receipt can be reopened).';

export const DEVNET_NOTE = 'Devnet SOL and test tokens have no monetary value. Fiat figures use live mainnet prices for illustration only.';

/* ------------------------------------------------------------------ */
/* Amount helpers                                                     */
/* ------------------------------------------------------------------ */

const ZERO = BigInt(0);
const toUi = (raw: bigint, decimals: number) => Number(raw) / 10 ** decimals;

export const formatAmount = (n: number, symbol: string) => {
    const digits = symbol === 'SOL' ? 9 : n !== 0 && Math.abs(n) < 1 ? 6 : 4;
    return `${n.toLocaleString('en-US', { minimumFractionDigits: Math.min(digits, 4), maximumFractionDigits: digits })} ${symbol}`;
};

export const assetValue = (a: ReceiptAsset, c: Currency) => (a.price[c] === null ? null : a.net * (a.price[c] as number));

export const receiptTotals = (r: ValuationReceipt) => {
    const sum = (c: Currency) => r.assets.reduce((acc, a) => acc + (assetValue(a, c) ?? 0), 0);
    return { usd: sum('usd'), gbp: sum('gbp'), unpriced: r.assets.filter((a) => a.price.usd === null).length };
};

/* ------------------------------------------------------------------ */
/* Parse a confirmed sweep transaction                                */
/* ------------------------------------------------------------------ */

interface Move {
    mint: string | null;
    gross: number;
    fee: number;
}

const byOwner = (list: TokenBalance[] | null | undefined, owner: string) => {
    const out = new Map<string, { raw: bigint; decimals: number }>();
    for (const b of list ?? []) {
        if (b.owner !== owner) continue;
        const cur = out.get(b.mint);
        const raw = BigInt(b.uiTokenAmount.amount);
        out.set(b.mint, { raw: (cur?.raw ?? ZERO) + raw, decimals: b.uiTokenAmount.decimals });
    }
    return out;
};

/**
 * Exact SOL + SPL movements out of the vault in one transaction.
 * gross = what left the vault; fee = what the treasury received (fallback: gross − destination received).
 */
export const parseSweepTx = (tx: ParsedTransactionWithMeta, vault: string, destination: string, treasury: string | null): Move[] => {
    const meta = tx.meta;
    if (!meta) return [];
    const keys = tx.transaction.message.accountKeys.map((k) => k.pubkey.toBase58());
    const moves: Move[] = [];

    // Native SOL
    const vi = keys.indexOf(vault);
    if (vi >= 0) {
        const gross = meta.preBalances[vi] - meta.postBalances[vi];
        if (gross > 0) {
            let fee: number | null = null;
            const ti = treasury ? keys.indexOf(treasury) : -1;
            if (ti > 0) fee = meta.postBalances[ti] - meta.preBalances[ti];
            if (fee === null) {
                const di = keys.indexOf(destination);
                if (di >= 0) fee = gross - (meta.postBalances[di] - meta.preBalances[di] + (di === 0 ? meta.fee : 0));
            }
            const feeL = Math.min(gross, Math.max(0, fee ?? 0));
            moves.push({ mint: null, gross: gross / 1e9, fee: feeL / 1e9 });
        }
    }

    // SPL tokens (balances indexed by owner, so ATAs created in this tx count from zero)
    const vPre = byOwner(meta.preTokenBalances, vault);
    const vPost = byOwner(meta.postTokenBalances, vault);
    const feeOwner = treasury ?? destination;
    const fPre = byOwner(meta.preTokenBalances, feeOwner);
    const fPost = byOwner(meta.postTokenBalances, feeOwner);
    const dPre = byOwner(meta.preTokenBalances, destination);
    const dPost = byOwner(meta.postTokenBalances, destination);

    for (const [mint, pre] of vPre) {
        const gross = pre.raw - (vPost.get(mint)?.raw ?? ZERO);
        if (gross <= ZERO) continue;
        let fee = treasury
            ? (fPost.get(mint)?.raw ?? ZERO) - (fPre.get(mint)?.raw ?? ZERO)
            : gross - ((dPost.get(mint)?.raw ?? ZERO) - (dPre.get(mint)?.raw ?? ZERO));
        if (fee < ZERO) fee = ZERO;
        if (fee > gross) fee = gross;
        moves.push({ mint, gross: toUi(gross, pre.decimals), fee: toUi(fee, pre.decimals) });
    }
    return moves;
};

/* ------------------------------------------------------------------ */
/* Prices (cached per signature in this browser only)                 */
/* ------------------------------------------------------------------ */

const PRICE_KEY = (sig: string) => `deadbolt:receipt-prices:${sig}`;

const readPriceCache = (sig: string): Partial<Record<CoinId, PricePoint>> => {
    try {
        return JSON.parse(localStorage.getItem(PRICE_KEY(sig)) ?? '{}');
    } catch {
        return {};
    }
};

const writePriceCache = (sig: string, id: CoinId, p: PricePoint) => {
    try {
        localStorage.setItem(PRICE_KEY(sig), JSON.stringify({ ...readPriceCache(sig), [id]: p }));
    } catch {
        /* storage blocked */
    }
};

/** Cached price → live spot (just executed) → CoinGecko historical price nearest the block time. */
const priceFor = async (sig: string, id: CoinId | null, blockTime: number | null, spot: PriceMap | null): Promise<PricePoint> => {
    if (!id) return NO_PRICE;
    const hit = readPriceCache(sig)[id];
    if (hit && hit.usd !== null) return hit;
    let p: PricePoint = NO_PRICE;
    const s = spot?.[id];
    if (s) p = { usd: s.usd, gbp: s.gbp, at: s.last_updated_at ?? null, source: 'spot' };
    else if (blockTime) p = await fetchHistoricalPrice(id, blockTime);
    if (p.usd !== null) writePriceCache(sig, id, p);
    return p;
};

const toAssets = async (
    moves: Move[],
    sig: string,
    blockTime: number | null,
    spot: PriceMap | null,
    symbols: Record<string, string>,
): Promise<ReceiptAsset[]> =>
    Promise.all(
        moves.map(async (m) => {
            const coinId = m.mint === null ? 'solana' : MINT_COINS[m.mint] ?? null;
            const symbol = m.mint === null ? 'SOL' : symbols[m.mint] || (coinId ? COIN_SYMBOL[coinId] : shortAddress(m.mint));
            return { mint: m.mint, symbol, coinId, gross: m.gross, fee: m.fee, net: m.gross - m.fee, signature: sig, price: await priceFor(sig, coinId, blockTime, spot) };
        }),
    );

const resolveSymbols = async (moves: Move[], resolver?: SymbolResolver) => {
    const mints = [...new Set(moves.map((m) => m.mint).filter((m): m is string => !!m))];
    if (!mints.length || !resolver) return {};
    try {
        return await resolver(mints);
    } catch {
        return {};
    }
};

const fetchTx = async (connection: Connection, sig: string, attempts = 3) => {
    for (let i = 0; i < attempts; i++) {
        try {
            const tx = await connection.getParsedTransaction(sig, { commitment: 'confirmed', maxSupportedTransactionVersion: 0 });
            if (tx?.meta) return tx;
        } catch (e) {
            console.warn('[DeadBolt] receipt tx lookup failed', e);
        }
        if (i < attempts - 1) await new Promise((r) => setTimeout(r, 1500));
    }
    return null;
};

/* ------------------------------------------------------------------ */
/* Build: right after execution                                       */
/* ------------------------------------------------------------------ */

export const receiptFromExecution = async (opts: {
    connection: Connection;
    kind: SweepKind;
    signature: string;
    vault: string;
    destination: string;
    treasury: string | null;
    spot: PriceMap | null;
    pendingMints: string[];
    /** Used only if the confirmed transaction can't be read. */
    estimate: { grossSol: number; feeSol: number };
    symbols?: SymbolResolver;
}): Promise<ValuationReceipt> => {
    const { connection, kind, signature, vault, destination, treasury, spot } = opts;
    const tx = await fetchTx(connection, signature);
    const moves = tx ? parseSweepTx(tx, vault, destination, treasury) : [];
    const onChain = !!tx && moves.length > 0;
    const finalMoves: Move[] = onChain ? moves : [{ mint: null, gross: opts.estimate.grossSol, fee: opts.estimate.feeSol }];
    const blockTime = tx?.blockTime ?? Math.floor(Date.now() / 1000);
    const assets = await toAssets(finalMoves, signature, blockTime, spot, await resolveSymbols(finalMoves, opts.symbols));
    return {
        kind,
        vault,
        destination,
        signature,
        executedAt: new Date(blockTime * 1000).toISOString(),
        amountSource: onChain ? 'on-chain' : 'estimated',
        assets,
        pendingMints: opts.pendingMints,
        cluster: CLUSTER,
    };
};

/* ------------------------------------------------------------------ */
/* Build: reopen later from chain history                             */
/* ------------------------------------------------------------------ */

const KILL_LOG = /Instruction: TriggerKillSwitch/;
const CLAIM_LOG = /Instruction: ClaimExpiredVault/;
const SWEEP_LOG = /Instruction: SweepTokens/;

/**
 * Rebuilds the receipt for a swept vault: finds the kill-switch / claim transaction (plus any later manual
 * token sweeps) in the vault's history and values each asset. Prices captured at execution in this browser
 * are reused; otherwise CoinGecko's historical price nearest the block time is used.
 */
export const receiptFromChain = async (opts: {
    connection: Connection;
    vault: string;
    destination: string;
    treasury: string | null;
    pendingMints: string[];
    symbols?: SymbolResolver;
}): Promise<ValuationReceipt | null> => {
    const { connection, vault, destination, treasury } = opts;
    const sigs = (await connection.getSignaturesForAddress(new PublicKey(vault), { limit: 200 }, 'confirmed')).filter((s) => !s.err);

    let main: { tx: ParsedTransactionWithMeta; sig: string; kind: SweepKind } | null = null;
    const followUps: { tx: ParsedTransactionWithMeta; sig: string }[] = [];

    // Newest first: manual token sweeps come after the main sweep, so we meet them first.
    for (let i = 0; i < sigs.length && !main; i += 20) {
        const batch = sigs.slice(i, i + 20).map((s) => s.signature);
        const txs = await connection.getParsedTransactions(batch, { commitment: 'confirmed', maxSupportedTransactionVersion: 0 });
        txs.forEach((tx, j) => {
            if (main || !tx?.meta) return;
            const logs = (tx.meta.logMessages ?? []).join('\n');
            if (KILL_LOG.test(logs) || CLAIM_LOG.test(logs)) main = { tx, sig: batch[j], kind: KILL_LOG.test(logs) ? 'kill' : 'claim' };
            else if (SWEEP_LOG.test(logs)) followUps.push({ tx, sig: batch[j] });
        });
    }
    if (!main) return null;
    const m = main as { tx: ParsedTransactionWithMeta; sig: string; kind: SweepKind };

    const groups = [
        { sig: m.sig, blockTime: m.tx.blockTime ?? null, moves: parseSweepTx(m.tx, vault, destination, treasury) },
        ...followUps
            .reverse()
            .map((f) => ({ sig: f.sig, blockTime: f.tx.blockTime ?? null, moves: parseSweepTx(f.tx, vault, destination, treasury).filter((x) => x.mint) })),
    ];
    const symbols = await resolveSymbols(groups.flatMap((g) => g.moves), opts.symbols);
    const assets = (await Promise.all(groups.map((g) => toAssets(g.moves, g.sig, g.blockTime, null, symbols)))).flat();

    return {
        kind: m.kind,
        vault,
        destination,
        signature: m.sig,
        executedAt: m.tx.blockTime ? new Date(m.tx.blockTime * 1000).toISOString() : new Date().toISOString(),
        amountSource: 'on-chain',
        assets,
        pendingMints: opts.pendingMints,
        cluster: CLUSTER,
    };
};

/* ------------------------------------------------------------------ */
/* Plain-text version for clipboard                                   */
/* ------------------------------------------------------------------ */

export const priceSourceLabel = (p: PricePoint) =>
    p.source === 'spot' ? 'spot at execution' : p.source === 'historical' ? 'CoinGecko historical (nearest to block time)' : 'unpriced';

export const receiptToText = (r: ValuationReceipt) => {
    const money = (v: number | null, c: Currency) => (v === null ? 'unpriced' : formatFiat(v, c));
    const totals = receiptTotals(r);
    const lines = [
        'DEADBOLT · BENEFICIARY VALUATION & TAX RECEIPT',
        '',
        `Event:                ${receiptEventLabel(r.kind)}`,
        `Executed (UTC):       ${formatUtc(r.executedAt)}`,
        `Network:              Solana ${r.cluster}`,
        `Vault:                ${r.vault}`,
        `Destination wallet:   ${r.destination}`,
        `Transaction:          ${r.signature}`,
        `Amounts:              ${r.amountSource === 'on-chain' ? 'read from confirmed transaction(s)' : 'estimated from pre-sweep balance'}`,
        '',
        'ASSETS',
    ];
    for (const a of r.assets) {
        lines.push(
            `- ${a.symbol}${a.mint ? ` (${a.mint})` : ''}`,
            `    Swept ${formatAmount(a.gross, a.symbol)} · fee ${formatAmount(a.fee, a.symbol)} · received ${formatAmount(a.net, a.symbol)}`,
            `    Unit price ${a.price.usd === null ? 'unavailable' : `${formatFiat(a.price.usd, 'usd')} / ${a.price.gbp === null ? '—' : formatFiat(a.price.gbp, 'gbp')}`} (${priceSourceLabel(a.price)}, ${formatUnixUtc(a.price.at)})`,
            `    Value ${money(assetValue(a, 'usd'), 'usd')} · ${money(assetValue(a, 'gbp'), 'gbp')}`,
        );
        if (a.signature !== r.signature) lines.push(`    Separate sweep tx: ${a.signature}`);
    }
    lines.push(
        '',
        `TOTAL NET VALUE:      ${formatFiat(totals.usd, 'usd')} · ${formatFiat(totals.gbp, 'gbp')}${totals.unpriced ? ` (excludes ${totals.unpriced} unpriced asset${totals.unpriced === 1 ? '' : 's'})` : ''}`,
    );
    if (r.pendingMints.length) lines.push(`Still in vault (not yet swept): ${r.pendingMints.length} token${r.pendingMints.length === 1 ? '' : 's'}`);
    lines.push(
        '',
        `Transaction record:   ${explorerTx(r.signature)}`,
        `CoinGecko history:    ${coinHistoryUrl('solana')}`,
        '',
        'Price data provided by CoinGecko (https://www.coingecko.com).',
        RECEIPT_DISCLAIMER,
    );
    if (!IS_MAINNET) lines.push(DEVNET_NOTE);
    return lines.join('\n');
};
