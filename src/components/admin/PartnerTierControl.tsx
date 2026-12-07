import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useDeadBolt } from '@/hooks/useDeadBolt';
import { cn } from '@/lib/utils';

/** 10% (post-launch default) · 15% (launch default) · 20% / 25% (VIP partners). */
const QUICK = [1000, 1500, 2000, 2500];
/** Policy cap for custom VIP tiers (the program itself accepts up to 100%). */
const MAX_TIER_PCT = 50;

interface Props {
    partner: string;
    /** Active custom bps, or null when the partner follows the global default. */
    customBps: number | null;
    onChanged: () => void;
}

/** Inline "Adjust Tier": quick pills, custom %, and reset to default (closes the PartnerTier PDA). */
const PartnerTierControl = ({ partner, customBps, onChanged }: Props) => {
    const { setPartnerTier, clearPartnerTier, pending } = useDeadBolt();
    const [custom, setCustom] = useState('');
    const busy = pending === `tier:${partner}`;

    const customNum = Number(custom);
    const customValid = custom !== '' && Number.isFinite(customNum) && customNum >= 0 && customNum <= MAX_TIER_PCT;

    const apply = async (bps: number) => {
        if (await setPartnerTier(partner, bps)) {
            setCustom('');
            onChanged();
        }
    };
    const reset = async () => {
        if (await clearPartnerTier(partner)) onChanged();
    };

    const pill = (active: boolean) =>
        cn(
            'h-7 rounded-md border px-2 text-[11px] font-semibold tabular-nums transition-colors disabled:opacity-50',
            active ? 'border-primary/60 bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:border-border-strong hover:text-foreground',
        );

    return (
        <div className="flex flex-wrap items-center justify-end gap-1.5">
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
            {QUICK.map((bps) => (
                <button key={bps} disabled={busy || customBps === bps} onClick={() => apply(bps)} className={pill(customBps === bps)}>
                    {bps / 100}%
                </button>
            ))}
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    if (customValid) apply(Math.round(customNum * 100));
                }}
                className="flex items-center gap-1"
            >
                <Input
                    value={custom}
                    onChange={(e) => setCustom(e.target.value)}
                    type="number"
                    min={0}
                    max={MAX_TIER_PCT}
                    step="0.01"
                    placeholder={`≤${MAX_TIER_PCT}%`}
                    title={`Custom commission, 0–${MAX_TIER_PCT}%`}
                    aria-label="Custom commission percent"
                    className="h-7 w-16 bg-surface-sunken px-2 font-mono text-[11px]"
                />
                <button type="submit" disabled={busy || !customValid} className={pill(false)}>
                    Set
                </button>
            </form>
            {customBps !== null && (
                <button disabled={busy} onClick={reset} className="h-7 px-1.5 text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline disabled:opacity-50">
                    Reset
                </button>
            )}
        </div>
    );
};

export default PartnerTierControl;
