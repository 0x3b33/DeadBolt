import { useEffect, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { useDeadBolt } from '@/hooks/useDeadBolt';
import { Input } from '@/components/ui/input';
import { IS_TEST_CLUSTER, SECONDS_PER_DAY, timeoutLabel } from '@/lib/constants';
import { MAX_TIMEOUT_SECONDS } from '@/lib/deadbolt';
import { cn } from '@/lib/utils';

const PRESETS: { label: string; seconds: number; testOnly?: boolean }[] = [
    { label: '30 Days', seconds: 30 * SECONDS_PER_DAY },
    { label: '90 Days', seconds: 90 * SECONDS_PER_DAY },
    { label: '180 Days', seconds: 180 * SECONDS_PER_DAY },
    { label: '1 Year', seconds: 365 * SECONDS_PER_DAY },
    { label: '1 Min (Test)', seconds: 60, testOnly: true },
];

const MAX_DAYS = MAX_TIMEOUT_SECONDS / SECONDS_PER_DAY;

interface Props {
    currentSeconds: number;
    busy: boolean;
    onConfirm: (seconds: number) => Promise<boolean>;
    onClose: () => void;
}

/** Inline selector for the owner-only, fee-free update_timeout instruction. */
const ChangeTimerPanel = ({ currentSeconds, busy, onConfirm, onClose }: Props) => {
    const { readSdk } = useDeadBolt();
    /** undefined = checking, false = old program on-chain (instruction missing). */
    const [live, setLive] = useState<boolean | null | undefined>(undefined);
    useEffect(() => {
        let cancelled = false;
        readSdk.isUpdateTimeoutLive().then((v) => !cancelled && setLive(v));
        return () => {
            cancelled = true;
        };
    }, [readSdk]);

    const presets = PRESETS.filter((p) => !p.testOnly || IS_TEST_CLUSTER);
    const [selected, setSelected] = useState<number | 'custom'>(
        presets.find((p) => p.seconds === currentSeconds)?.seconds ?? 'custom',
    );
    const [customDays, setCustomDays] = useState(
        presets.some((p) => p.seconds === currentSeconds) ? '' : String(Math.max(1, Math.round(currentSeconds / SECONDS_PER_DAY))),
    );

    const days = Number(customDays);
    const customValid = Number.isInteger(days) && days >= 1 && days <= MAX_DAYS;
    const seconds = selected === 'custom' ? (customValid ? days * SECONDS_PER_DAY : null) : selected;
    const unchanged = seconds === currentSeconds;

    const submit = async () => {
        if (seconds === null || unchanged || live === false) return;
        if (await onConfirm(seconds)) onClose();
    };

    return (
        <div className="rounded-lg border border-border-strong bg-surface-sunken p-4">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <p className="text-sm font-semibold">Change check-in timer</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                        Currently <span className="font-mono text-foreground">{timeoutLabel(currentSeconds)}</span>. The countdown restarts
                        from now, so a shorter timer never expires instantly.
                    </p>
                </div>
                <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground">
                    <X className="h-4 w-4" />
                </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label="New timer">
                {presets.map((p) => (
                    <button
                        key={p.label}
                        role="radio"
                        aria-checked={selected === p.seconds}
                        onClick={() => setSelected(p.seconds)}
                        className={cn(
                            'h-9 rounded-lg border px-3 text-sm font-medium transition-colors',
                            selected === p.seconds
                                ? 'border-primary bg-primary/10 text-primary'
                                : 'border-border bg-surface text-muted-foreground hover:text-foreground',
                            p.testOnly && selected !== p.seconds && 'border-dashed',
                        )}
                    >
                        {p.label}
                    </button>
                ))}
                <button
                    role="radio"
                    aria-checked={selected === 'custom'}
                    onClick={() => setSelected('custom')}
                    className={cn(
                        'h-9 rounded-lg border px-3 text-sm font-medium transition-colors',
                        selected === 'custom' ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-surface text-muted-foreground hover:text-foreground',
                    )}
                >
                    Custom
                </button>
            </div>

            {selected === 'custom' && (
                <div className="mt-3 flex items-center gap-2">
                    <Input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={MAX_DAYS}
                        value={customDays}
                        onChange={(e) => setCustomDays(e.target.value)}
                        placeholder="e.g. 45"
                        className="h-9 w-28 bg-surface font-mono text-sm"
                        aria-label="Custom days"
                    />
                    <span className="text-sm text-muted-foreground">days</span>
                    {customDays && !customValid && <span className="text-xs text-danger">1 – {MAX_DAYS.toLocaleString()} whole days</span>}
                </div>
            )}

            {live === false && (
                <p className="mt-4 rounded-md border border-warning/40 bg-warning/[0.07] px-3 py-2 text-xs text-warning">
                    Upgrade pending: the program on devnet doesn't include timer changes yet. This unlocks automatically once the
                    upgrade is deployed.
                </p>
            )}

            <div className="mt-4 flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs font-medium text-safe">No DeadBolt fee — network gas only</p>
                <button
                    onClick={submit}
                    disabled={busy || seconds === null || unchanged || live === false || live === undefined}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50"
                >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    {unchanged ? 'Already set' : seconds ? `Set ${timeoutLabel(seconds)} Timer` : 'Set Timer'}
                </button>
            </div>
        </div>
    );
};

export default ChangeTimerPanel;
