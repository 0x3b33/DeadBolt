import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fetchPrices, formatFiat, type CoinId, type Currency, type PriceMap } from '@/lib/coingecko';

const STORAGE_KEY = 'deadbolt:currency';
const REFRESH_MS = 60_000;

/** Saved choice wins; otherwise GBP for UK browser locales / London timezone, else USD. */
const detectCurrency = (): Currency => {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === 'usd' || saved === 'gbp') return saved;
    } catch {
        /* storage blocked */
    }
    if (typeof navigator === 'undefined') return 'usd';
    const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
    if (langs.some((l) => /-(GB|UK)$/i.test(l ?? ''))) return 'gbp';
    try {
        if (Intl.DateTimeFormat().resolvedOptions().timeZone === 'Europe/London') return 'gbp';
    } catch {
        /* ignore */
    }
    return 'usd';
};

interface FiatContextValue {
    currency: Currency;
    setCurrency: (c: Currency) => void;
    prices: PriceMap | null;
    status: 'loading' | 'ready' | 'error';
    /** Spot price of a coin in the given (or active) currency. */
    priceOf: (id: CoinId, currency?: Currency) => number | null;
    /** Converts a SOL amount to fiat at the live SOL price. */
    solToFiat: (sol: number, currency?: Currency) => number | null;
    format: (value: number, currency?: Currency) => string;
    /** Re-fetches prices; `force` skips the 60s cache. Resolves with the latest map (or null on failure). */
    refreshPrices: (force?: boolean) => Promise<PriceMap | null>;
}

const FiatContext = createContext<FiatContextValue | null>(null);

/** Client-side only: valuations are computed in the browser and never stored anywhere. */
export const FiatProvider = ({ children }: { children: ReactNode }) => {
    const [currency, setCurrencyState] = useState<Currency>(detectCurrency);
    const [prices, setPrices] = useState<PriceMap | null>(null);
    const [status, setStatus] = useState<FiatContextValue['status']>('loading');

    const setCurrency = useCallback((c: Currency) => {
        setCurrencyState(c);
        try {
            localStorage.setItem(STORAGE_KEY, c);
        } catch {
            /* ignore */
        }
    }, []);

    const refreshPrices = useCallback(async (force = false) => {
        try {
            const data = await fetchPrices({ force });
            setPrices(data);
            setStatus('ready');
            return data;
        } catch (e) {
            console.warn('[DeadBolt] price fetch failed', e);
            setStatus((s) => (s === 'ready' ? s : 'error'));
            return null;
        }
    }, []);

    useEffect(() => {
        refreshPrices();
        const id = setInterval(() => {
            if (!document.hidden) refreshPrices();
        }, REFRESH_MS);
        return () => clearInterval(id);
    }, [refreshPrices]);

    const value = useMemo<FiatContextValue>(() => {
        const priceOf = (id: CoinId, c: Currency = currency) => prices?.[id]?.[c] ?? null;
        return {
            currency,
            setCurrency,
            prices,
            status,
            priceOf,
            solToFiat: (sol, c = currency) => {
                const p = priceOf('solana', c);
                return p === null || !Number.isFinite(sol) ? null : sol * p;
            },
            format: (v, c = currency) => formatFiat(v, c),
            refreshPrices,
        };
    }, [currency, setCurrency, prices, status, refreshPrices]);

    return <FiatContext.Provider value={value}>{children}</FiatContext.Provider>;
};

export const useFiat = () => {
    const ctx = useContext(FiatContext);
    if (!ctx) throw new Error('useFiat must be used inside <FiatProvider>');
    return ctx;
};
