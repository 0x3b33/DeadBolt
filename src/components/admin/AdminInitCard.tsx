import { useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { Loader2, Rocket } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useDeadBolt } from '@/hooks/useDeadBolt';
import { DEFAULT_ANNUAL_FEE_SOL, shortAddress } from '@/lib/constants';
import { configAddress } from '@/lib/configAddress';

const AdminInitCard = () => {
    const { publicKey } = useWallet();
    const { initializeConfig, pending } = useDeadBolt();
    const [fee, setFee] = useState(String(DEFAULT_ANNUAL_FEE_SOL));
    // DEFAULT_PARTNER_BPS (1500) in lib.rs — partners earn from annual fees only.
    const [pct, setPct] = useState('15');

    const feeNum = Number(fee);
    const pctNum = Number(pct);
    const bps = Math.round(pctNum * 100);
    const feeErr = !fee || !Number.isFinite(feeNum) || feeNum < 0 ? 'Enter 0 or more' : null;
    const pctErr = !pct || !Number.isFinite(pctNum) || pctNum < 0 || pctNum > 100 ? 'Between 0 and 100' : null;
    const busy = pending === 'admin:init';

    return (
        <div className="panel mx-auto max-w-2xl p-6 sm:p-8">
            <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/15">
                    <Rocket className="h-5 w-5 text-primary" />
                </span>
                <div>
                    <h2 className="font-display text-2xl font-semibold tracking-tight">Initialize Protocol Config</h2>
                    <p className="text-sm text-muted-foreground">One-time setup. Nobody can create vaults until this exists.</p>
                </div>
            </div>

            <div className="mt-7 grid gap-6 sm:grid-cols-2">
                <div className="space-y-2">
                    <Label htmlFor="init-fee">Annual Fee</Label>
                    <div className="relative">
                        <Input id="init-fee" type="number" min={0} step="0.01" value={fee} onChange={(e) => setFee(e.target.value)} className="h-11 bg-surface-sunken pr-14 font-mono" />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">SOL</span>
                    </div>
                    <p className={feeErr ? 'text-xs text-danger' : 'text-xs text-muted-foreground'}>{feeErr ?? 'Charged at creation, then renewed yearly from vaults.'}</p>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="init-pct">Partner Revenue Share</Label>
                    <div className="relative">
                        <Input id="init-pct" type="number" min={0} max={100} step="0.01" value={pct} onChange={(e) => setPct(e.target.value)} className="h-11 bg-surface-sunken pr-10 font-mono" />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
                    </div>
                    <p className={pctErr ? 'text-xs text-danger' : 'font-mono text-xs text-muted-foreground'}>{pctErr ?? `= ${bps} bps`}</p>
                </div>
            </div>

            <dl className="mt-6 space-y-2 rounded-lg border border-border bg-surface-sunken p-4 font-mono text-xs">
                <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Admin & treasury</dt>
                    <dd>{publicKey ? shortAddress(publicKey.toBase58(), 6) : '—'} (you)</dd>
                </div>
                <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Config address</dt>
                    <dd>{shortAddress(configAddress, 6)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Rescue fee</dt>
                    <dd>0.5% (adjustable later, hard cap 5%)</dd>
                </div>
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">You can change the treasury, fee, partner share and admin later.</p>

            <button
                onClick={() => initializeConfig(feeNum, bps)}
                disabled={!!feeErr || !!pctErr || busy}
                className="mt-7 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-60"
            >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Initialize Config
            </button>
        </div>
    );
};

export default AdminInitCard;
