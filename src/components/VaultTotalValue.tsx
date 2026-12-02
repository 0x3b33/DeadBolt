import { useFiat } from '@/hooks/useFiat';
import { MINT_COINS, type Currency } from '@/lib/coingecko';
import { cn } from '@/lib/utils';

/** One SPL holding inside a vault, as reported by VaultTokens. */
export interface VaultTokenValue {
    mint: string;
    amount: number;
    symbol: string;
}

interface Props {
    sol: number;
    tokens: VaultTokenValue[];
    className?: string;
}

/**
 * Combined live value of everything the kill switch protects: native SOL + every priced SPL token,
 * using the same CoinGecko feed as the rest of the app. Computed in the browser, never stored.
 */
const VaultTotalValue = ({ sol, tokens, className }: Props) => {
    const { currency, priceOf, format, status } = useFiat();
    const other: Currency = currency === 'gbp' ? 'usd' : 'gbp';

    const assets = [
        { key: 'sol', symbol: 'SOL', amount: sol, coin: 'solana' as const },
        ...tokens.map((t) => ({ key: t.mint, symbol: t.symbol, amount: t.amount, coin: MINT_COINS[t.mint] ?? null })),
    ];

    const total = (c: Currency) => {
        const solPrice = priceOf('solana', c);
        if (solPrice === null) return null;
        return assets.reduce((sum, a) => {
            const p = a.coin ? priceOf(a.coin, c) : null;
            return p === null || !Number.isFinite(a.amount) ? sum : sum + a.amount * p;
        }, 0);
    };

    const main = total(currency);
    const secondary = total(other);
    const unpriced = assets.filter((a) => !a.coin).length;

    return (
        <div className={cn('border-t border-border pt-3', className)}>
            <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">Total protected</p>
            {main === null ? (
                <p className="mt-1 font-mono text-sm text-muted-foreground">{status === 'error' ? 'Price unavailable' : '≈ …'}</p>
            ) : (
                <p className="mt-1 font-mono tabular-nums">
                    <span className="text-lg font-semibold text-primary">{format(main)}</span>
                    {secondary !== null && <span className="ml-1.5 text-sm text-muted-foreground">({format(secondary, other)})</span>}
                </p>
            )}
            <ul className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {assets.map((a) => (
                    <li
                        key={a.key}
                        title={a.coin ? undefined : 'No CoinGecko price — not included in the total'}
                        className={cn(
                            'inline-flex items-center gap-1 rounded-full border border-border bg-surface-sunken py-0.5 pl-0.5 pr-2 text-[10px] font-medium',
                            !a.coin && 'opacity-50',
                        )}
                    >
                        <span className="grid h-3.5 w-3.5 place-items-center rounded-full bg-surface-raised font-mono text-[8px] text-primary">
                            {a.symbol.charAt(0)}
                        </span>
                        {a.symbol}
                    </li>
                ))}
            </ul>
            {unpriced > 0 && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                    {unpriced} token{unpriced === 1 ? '' : 's'} without a CoinGecko price not included.
                </p>
            )}
        </div>
    );
};

export default VaultTotalValue;
