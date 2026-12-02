import { useFiat } from '@/hooks/useFiat';
import type { Currency } from '@/lib/coingecko';
import { cn } from '@/lib/utils';

const OPTIONS: { value: Currency; label: string }[] = [
    { value: 'gbp', label: '£ GBP' },
    { value: 'usd', label: '$ USD' },
];

/** GBP / USD switch — the choice is saved in this browser only. */
const CurrencyToggle = ({ className }: { className?: string }) => {
    const { currency, setCurrency } = useFiat();
    return (
        <div
            role="group"
            aria-label="Display currency"
            className={cn('flex h-9 items-center rounded-lg border border-border bg-surface p-0.5 font-mono text-[11px] font-semibold', className)}
        >
            {OPTIONS.map((o) => (
                <button
                    key={o.value}
                    type="button"
                    aria-pressed={currency === o.value}
                    onClick={() => setCurrency(o.value)}
                    className={cn(
                        'h-full rounded-md px-2.5 tracking-wider transition-colors',
                        currency === o.value ? 'bg-surface-raised text-primary shadow-card' : 'text-muted-foreground hover:text-foreground',
                    )}
                >
                    {o.label}
                </button>
            ))}
        </div>
    );
};

export default CurrencyToggle;
