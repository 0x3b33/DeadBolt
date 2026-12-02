/**
 * CoinGecko price service.
 *
 * Key handling: the paid Analyst key lives only in the `coingecko` Supabase edge function
 * (secret COINGECKO_API_KEY), which calls pro-api.coingecko.com with the `x-cg-pro-api-key` header.
 * If the backend isn't configured (e.g. someone runs the repo keyless) or it fails, we call the
 * public api.coingecko.com directly — no key involved.
 *
 * Privacy: only public coin ids are ever sent. Wallet addresses and vault balances never leave the browser.
 */

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const HAS_BACKEND = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

const PUBLIC_API = 'https://api.coingecko.com/api/v3';
export const COINGECKO_URL = 'https://www.coingecko.com';

export const COINGECKO_IDS = ['solana', 'usd-coin', 'tether', 'coinbase-wrapped-btc', 'wrapped-ethereum', 'jito-staked-sol'] as const;
export type CoinId = (typeof COINGECKO_IDS)[number];

export type Currency = 'usd' | 'gbp';

export interface CoinPrice {
    usd: number;
    gbp: number;
    usd_24h_change?: number;
    gbp_24h_change?: number;
    /** Unix seconds — when CoinGecko last updated this price. */
    last_updated_at?: number;
}
export type PriceMap = Partial<Record<CoinId, CoinPrice>>;

export interface ChartPoint {
    /** Unix ms */
    t: number;
    /** USD price */
    p: number;
}

/** CoinGecko's public historical price table — linked from valuation receipts for tax/probate. */
export const coinHistoryUrl = (id: CoinId) => `${COINGECKO_URL}/en/coins/${id}/historical_data`;

const PRICE_PATH = `/simple/price?ids=${COINGECKO_IDS.join(',')}&vs_currencies=usd,gbp&include_24hr_change=true&include_last_updated_at=true`;
const PRICE_TTL = 60_000;
const CHART_TTL = 30 * 60_000;
const CHART_POINTS = 60;

const FORMATTERS: Record<Currency, Intl.NumberFormat> = {
    usd: new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    gbp: new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: 2, maximumFractionDigits: 2 }),
};
export const formatFiat = (value: number, currency: Currency) => FORMATTERS[currency].format(value);

/* ------------------------------------------------------------------ */
/* Transport                                                          */
/* ------------------------------------------------------------------ */

const viaBackend = async <T,>(body: Record<string, unknown>): Promise<T> => {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/coingecko`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.data) throw new Error(json?.error ?? `Price service error (${res.status})`);
    return json.data as T;
};

const viaPublic = async <T,>(path: string): Promise<T> => {
    const res = await fetch(`${PUBLIC_API}${path}`, { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`CoinGecko error (${res.status})`);
    return res.json() as Promise<T>;
};

const downsample = (series: [number, number][]): ChartPoint[] => {
    if (!Array.isArray(series) || series.length === 0) return [];
    const step = Math.max(1, Math.floor(series.length / CHART_POINTS));
    const out = series.filter((_, i) => i % step === 0);
    if (out[out.length - 1] !== series[series.length - 1]) out.push(series[series.length - 1]);
    return out.map(([t, p]) => ({ t, p }));
};

/* ------------------------------------------------------------------ */
/* Prices (60s client cache, shared in-flight request)                */
/* ------------------------------------------------------------------ */

let priceCache: { at: number; data: PriceMap } | null = null;
let priceInflight: Promise<PriceMap> | null = null;

const loadPrices = async (fresh: boolean): Promise<PriceMap> => {
    if (HAS_BACKEND) {
        try {
            return await viaBackend<PriceMap>({ type: 'prices', fresh });
        } catch (e) {
            console.warn('[coingecko] backend unavailable, using public API', e);
        }
    }
    return viaPublic<PriceMap>(PRICE_PATH);
};

/** Live prices + 24h change in USD and GBP. `force` bypasses the 60s cache (used for receipts). */
export const fetchPrices = async ({ force = false }: { force?: boolean } = {}): Promise<PriceMap> => {
    if (!force && priceCache && Date.now() - priceCache.at < PRICE_TTL) return priceCache.data;
    if (priceInflight) return priceInflight;
    priceInflight = loadPrices(force)
        .then((data) => {
            priceCache = { at: Date.now(), data };
            return data;
        })
        .finally(() => {
            priceInflight = null;
        });
    return priceInflight;
};

/* ------------------------------------------------------------------ */
/* 30-day chart (30 min client cache)                                 */
/* ------------------------------------------------------------------ */

const chartCache = new Map<CoinId, { at: number; data: ChartPoint[] }>();
const chartInflight = new Map<CoinId, Promise<ChartPoint[]>>();

const loadChart = async (id: CoinId): Promise<ChartPoint[]> => {
    if (HAS_BACKEND) {
        try {
            return await viaBackend<ChartPoint[]>({ type: 'chart', id });
        } catch (e) {
            console.warn('[coingecko] backend chart unavailable, using public API', e);
        }
    }
    const raw = await viaPublic<{ prices?: [number, number][] }>(`/coins/${id}/market_chart?vs_currency=usd&days=30`);
    return downsample(raw.prices ?? []);
};

export const fetchChart = async (id: CoinId): Promise<ChartPoint[]> => {
    const hit = chartCache.get(id);
    if (hit && Date.now() - hit.at < CHART_TTL) return hit.data;
    const pending = chartInflight.get(id);
    if (pending) return pending;
    const req = loadChart(id)
        .then((data) => {
            chartCache.set(id, { at: Date.now(), data });
            return data;
        })
        .finally(() => chartInflight.delete(id));
    chartInflight.set(id, req);
    return req;
};

/* ------------------------------------------------------------------ */
/* SPL mint → CoinGecko id                                            */
/* ------------------------------------------------------------------ */

export const COIN_SYMBOL: Record<CoinId, string> = {
    solana: 'SOL',
    'usd-coin': 'USDC',
    tether: 'USDT',
    'coinbase-wrapped-btc': 'cbBTC',
    'wrapped-ethereum': 'wETH',
    'jito-staked-sol': 'JitoSOL',
};

/** Known Solana mints (mainnet + common devnet test mints) priced via CoinGecko. Unknown mints are shown unpriced. */
export const MINT_COINS: Record<string, CoinId> = {
    EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: 'usd-coin',
    '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU': 'usd-coin',
    Gh9ZwEmdLJ8DscKNTkTqPbNwLNNBjuSzaG9Vp2KGtKJr: 'usd-coin',
    Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: 'tether',
    cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij: 'coinbase-wrapped-btc',
    // Wormhole-bridged ETH — priced as wrapped ETH.
    '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs': 'wrapped-ethereum',
    J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn: 'jito-staked-sol',
    So11111111111111111111111111111111111111112: 'solana',
};

/* ------------------------------------------------------------------ */
/* Historical price (for reopened receipts)                           */
/* ------------------------------------------------------------------ */

export interface PricePoint {
    usd: number | null;
    gbp: number | null;
    /** Unix seconds of the CoinGecko data point used. */
    at: number | null;
    /** `spot` = live price captured at execution; `historical` = nearest CoinGecko point to the block time. */
    source: 'spot' | 'historical' | 'none';
}

export const NO_PRICE: PricePoint = { usd: null, gbp: null, at: null, source: 'none' };

const nearestPoint = (series: [number, number][] | undefined, atMs: number): [number, number] | null => {
    if (!Array.isArray(series) || series.length === 0) return null;
    return series.reduce((best, cur) => (Math.abs(cur[0] - atMs) < Math.abs(best[0] - atMs) ? cur : best));
};

const historyViaPublic = async (id: CoinId, at: number): Promise<PricePoint> => {
    const lookup = async (vs: Currency) => {
        for (const span of [3600, 2 * 86_400]) {
            const raw = await viaPublic<{ prices?: [number, number][] }>(
                `/coins/${id}/market_chart/range?vs_currency=${vs}&from=${at - span}&to=${at + span}`,
            );
            const p = nearestPoint(raw.prices, at * 1000);
            if (p) return p;
        }
        return null;
    };
    const [usd, gbp] = await Promise.all([lookup('usd'), lookup('gbp')]);
    const ts = usd ?? gbp;
    return { usd: usd?.[1] ?? null, gbp: gbp?.[1] ?? null, at: ts ? Math.round(ts[0] / 1000) : null, source: 'historical' };
};

const historyInflight = new Map<string, Promise<PricePoint>>();

/** USD + GBP price nearest to `at` (unix seconds). Resolves to NO_PRICE on failure — never throws. */
export const fetchHistoricalPrice = (id: CoinId, at: number): Promise<PricePoint> => {
    const key = `${id}:${Math.floor(at / 300)}`;
    const pending = historyInflight.get(key);
    if (pending) return pending;
    const req = (async (): Promise<PricePoint> => {
        if (HAS_BACKEND) {
            try {
                const d = await viaBackend<{ usd: number | null; gbp: number | null; at: number | null }>({ type: 'history', id, at });
                return { ...d, source: 'historical' };
            } catch (e) {
                console.warn('[coingecko] backend history unavailable, using public API', e);
            }
        }
        try {
            return await historyViaPublic(id, at);
        } catch (e) {
            console.warn('[coingecko] historical price unavailable', e);
            return NO_PRICE;
        }
    })();
    historyInflight.set(key, req);
    req.finally(() => historyInflight.delete(key));
    return req;
};
