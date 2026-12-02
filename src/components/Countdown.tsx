import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

interface Props {
    lastCheckIn: number;
    timeoutSeconds: number;
    active: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');

const Countdown = ({ lastCheckIn, timeoutSeconds, active }: Props) => {
    const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));

    useEffect(() => {
        if (!active) return;
        const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
        return () => clearInterval(id);
    }, [active]);

    const deadline = lastCheckIn + timeoutSeconds;
    const remaining = Math.max(0, deadline - now);
    const fraction = timeoutSeconds > 0 ? remaining / timeoutSeconds : 0;
    const expired = remaining === 0;

    const days = Math.floor(remaining / 86400);
    const hours = Math.floor((remaining % 86400) / 3600);
    const mins = Math.floor((remaining % 3600) / 60);
    const secs = remaining % 60;

    const tone = !active
        ? 'text-muted-foreground'
        : expired || fraction < 0.1
          ? 'text-danger'
          : fraction < 0.3
            ? 'text-warning'
            : 'text-safe';
    const bar = !active ? 'bg-muted-foreground/40' : expired || fraction < 0.1 ? 'bg-danger' : fraction < 0.3 ? 'bg-warning' : 'bg-safe';

    const units: [number, string][] = [
        [days, 'days'],
        [hours, 'hrs'],
        [mins, 'min'],
        [secs, 'sec'],
    ];

    return (
        <div>
            <div className="mb-2 flex items-baseline justify-between">
                <span className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    {!active ? 'Timer stopped' : expired ? 'Recovery window open' : 'Time until recovery'}
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                    {new Date(deadline * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
            </div>
            <div className={cn('flex items-end gap-1 font-mono', tone)}>
                {units.map(([v, label], i) => (
                    <div key={label} className="flex items-end gap-1">
                        <span className="text-3xl font-semibold tabular-nums leading-none tracking-tight sm:text-4xl">
                            {i === 0 ? v : pad(v)}
                        </span>
                        <span className="mb-0.5 mr-2 text-[11px] text-muted-foreground">{label}</span>
                    </div>
                ))}
            </div>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-sunken">
                <div
                    className={cn('h-full rounded-full transition-[width] duration-1000 ease-linear', bar)}
                    style={{ width: `${Math.max(fraction * 100, expired ? 0 : 1)}%` }}
                />
            </div>
        </div>
    );
};

export default Countdown;
