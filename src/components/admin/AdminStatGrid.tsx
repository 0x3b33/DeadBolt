import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface AdminStat {
    label: string;
    value: ReactNode;
    suffix?: string;
    hint?: ReactNode;
    tone?: 'default' | 'safe' | 'warning' | 'danger' | 'primary';
}

const TONE: Record<NonNullable<AdminStat['tone']>, string> = {
    default: '',
    safe: 'text-safe',
    warning: 'text-warning',
    danger: 'text-danger',
    primary: 'text-primary',
};

/** Hairline-divided stat strip used across the admin tabs. */
const AdminStatGrid = ({ title, items, loading, cols = 4 }: { title?: string; items: AdminStat[]; loading?: boolean; cols?: 2 | 3 | 4 }) => (
    <div>
        {title && <h3 className="mb-2.5 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{title}</h3>}
        <div
            className={cn(
                'grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2',
                cols === 3 && 'lg:grid-cols-3',
                cols === 4 && 'lg:grid-cols-4',
            )}
        >
            {items.map((s) => (
                <div key={s.label} className="bg-surface px-5 py-4">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{s.label}</p>
                    <p className={cn('mt-1.5 font-mono text-2xl font-semibold tabular-nums', TONE[s.tone ?? 'default'])}>
                        {loading ? '…' : s.value}
                        {s.suffix && !loading && <span className="ml-1 text-sm font-normal text-muted-foreground">{s.suffix}</span>}
                    </p>
                    {s.hint && <div className="mt-0.5 text-[11px] text-muted-foreground">{s.hint}</div>}
                </div>
            ))}
        </div>
    </div>
);

export default AdminStatGrid;
