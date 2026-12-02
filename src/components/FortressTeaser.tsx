import { Lock } from 'lucide-react';
import { cn } from '@/lib/utils';

const TIERS = [
    { label: 'Standard', detail: '1 Vault', active: true },
    { label: 'Fortress', detail: '5 Shards', active: false },
    { label: 'Whale', detail: '20+ Shards', active: false },
];

/** V2 teaser: locked, non-interactive preview of tiered multi-vault sharding. */
const FortressTeaser = () => (
    <div aria-disabled="true" className="relative select-none rounded-lg border border-dashed border-border-strong bg-surface-sunken/60 p-4">
        <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <div>
                    <p className="text-sm font-medium">Fortress Multi-Shard Protection</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        Split a single deposit across isolated on-chain vaults with automated tripwire defense and anti-drain rate limiting. Built for high-value
                        treasuries.
                    </p>
                </div>
            </div>
            <span className="shrink-0 whitespace-nowrap rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">
                Coming soon • V2
            </span>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-1.5" role="group" aria-label="Protection tier (coming in V2)">
            {TIERS.map((t) => (
                <button
                    key={t.label}
                    type="button"
                    disabled
                    aria-pressed={t.active}
                    className={cn(
                        'h-9 cursor-not-allowed rounded-md border px-3 text-[13px] font-medium',
                        t.active ? 'border-primary/40 bg-primary/[0.06] text-primary/80' : 'border-border text-muted-foreground/60',
                    )}
                >
                    {t.label}
                    <span className="ml-1.5 font-mono text-[11px] opacity-75">
                        {t.detail}
                        {t.active && ' · Active'}
                    </span>
                </button>
            ))}
        </div>
    </div>
);

export default FortressTeaser;
