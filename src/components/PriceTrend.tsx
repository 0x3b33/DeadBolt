import Sparkline from './Sparkline';
import { useCoinChart } from '@/hooks/useCoinChart';
import type { CoinId } from '@/lib/coingecko';
import { cn } from '@/lib/utils';

/** Subtle 30-day CoinGecko trend (USD-based) with percentage change. */
const PriceTrend = ({ id = 'solana', symbol = 'SOL', className }: { id?: CoinId; symbol?: string; className?: string }) => {
    const { points, changePct, status } = useCoinChart(id);
    if (status === 'error') return null;

    const up = (changePct ?? 0) >= 0;
    return (
        <div className={cn('flex items-center gap-2.5', className)} title={`${symbol} price, last 30 days (USD, CoinGecko)`}>
            {points.length > 1 ? (
                <Sparkline points={points} width={96} height={26} className={cn('shrink-0 opacity-80', up ? 'text-safe' : 'text-danger')} />
            ) : (
                <span className="h-[26px] w-24 animate-pulse rounded bg-surface-raised" />
            )}
            <span className="font-mono text-[11px] leading-tight text-muted-foreground">
                {symbol} · 30d
                {changePct !== null && (
                    <span className={cn('block font-semibold', up ? 'text-safe' : 'text-danger')}>
                        {up ? '+' : ''}
                        {changePct.toFixed(1)}%
                    </span>
                )}
            </span>
        </div>
    );
};

export default PriceTrend;
