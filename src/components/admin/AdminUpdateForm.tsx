import { useEffect, useMemo, useState } from 'react';
import { LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js';
import { AlertTriangle, ArrowRight, Loader2 } from 'lucide-react';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useDeadBolt } from '@/hooks/useDeadBolt';
import { MAX_RESCUE_FEE_BPS } from '@/lib/deadbolt';
import type { ConfigView } from '@/lib/vaultTypes';

const HIGH_FEE_SOL = 1;

const validKey = (v: string) => {
    try {
        const k = new PublicKey(v.trim());
        return !k.equals(PublicKey.default);
    } catch {
        return false;
    }
};

const AdminUpdateForm = ({ config }: { config: ConfigView }) => {
    const { updateConfig, pending } = useDeadBolt();

    const initial = useMemo(
        () => ({
            fee: String(config.annualFeeLamports / LAMPORTS_PER_SOL),
            pct: String(config.partnerBps / 100),
            rescue: String(config.rescueFeeBps / 100),
            treasury: config.platformTreasury,
            admin: config.admin,
        }),
        [config],
    );
    const [form, setForm] = useState(initial);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [ackAdmin, setAckAdmin] = useState(false);

    // Re-sync after a successful update (config reloads).
    useEffect(() => setForm(initial), [initial]);

    const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

    const feeNum = Number(form.fee);
    const feeLamports = Math.round(feeNum * LAMPORTS_PER_SOL);
    const bps = Math.round(Number(form.pct) * 100);
    const rescueBps = Math.round(Number(form.rescue) * 100);

    const errors: Partial<Record<keyof typeof form, string>> = {};
    if (!form.fee || !Number.isFinite(feeNum) || feeNum < 0) errors.fee = 'Enter 0 or more';
    if (!form.pct || !Number.isFinite(Number(form.pct)) || bps < 0 || bps > 10_000) errors.pct = 'Between 0 and 100';
    if (!form.rescue || !Number.isFinite(Number(form.rescue)) || rescueBps < 0 || rescueBps > MAX_RESCUE_FEE_BPS)
        errors.rescue = `Between 0 and ${MAX_RESCUE_FEE_BPS / 100} (hard cap enforced on-chain)`;
    if (!validKey(form.treasury)) errors.treasury = 'Enter a valid Solana address';
    if (!validKey(form.admin)) errors.admin = 'Enter a valid Solana address';
    const hasErrors = Object.keys(errors).length > 0;

    const changes = useMemo(() => {
        if (hasErrors) return [];
        const list: { key: string; label: string; from: string; to: string; mono?: boolean }[] = [];
        if (feeLamports !== config.annualFeeLamports)
            list.push({ key: 'fee', label: 'Annual fee', from: `${config.annualFeeLamports / LAMPORTS_PER_SOL} SOL`, to: `${feeLamports / LAMPORTS_PER_SOL} SOL` });
        if (bps !== config.partnerBps)
            list.push({ key: 'pct', label: 'Default partner %', from: `${config.partnerBps / 100}%`, to: `${bps / 100}%` });
        if (rescueBps !== config.rescueFeeBps)
            list.push({ key: 'rescue', label: 'Emergency rescue fee', from: `${config.rescueFeeBps / 100}%`, to: `${rescueBps / 100}%` });
        if (form.treasury.trim() !== config.platformTreasury)
            list.push({ key: 'treasury', label: 'Treasury wallet', from: config.platformTreasury, to: form.treasury.trim(), mono: true });
        if (form.admin.trim() !== config.admin)
            list.push({ key: 'admin', label: 'Admin wallet', from: config.admin, to: form.admin.trim(), mono: true });
        return list;
    }, [hasErrors, feeLamports, bps, rescueBps, form.treasury, form.admin, config]);

    const adminChanging = changes.some((c) => c.key === 'admin');
    const busy = pending === 'admin:update';

    const submit = async () => {
        const has = (k: string) => changes.some((c) => c.key === k);
        const ok = await updateConfig({
            annualFeeLamports: has('fee') ? feeLamports : null,
            partnerBps: has('pct') ? bps : null,
            rescueFeeBps: has('rescue') ? rescueBps : null,
            newTreasury: has('treasury') ? form.treasury.trim() : null,
            newAdmin: has('admin') ? form.admin.trim() : null,
        });
        if (ok) {
            setConfirmOpen(false);
            setAckAdmin(false);
        }
    };

    const field = (k: keyof typeof form, label: string, suffix?: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
        <div className="space-y-2">
            <Label htmlFor={`upd-${k}`}>{label}</Label>
            <div className="relative">
                <Input
                    id={`upd-${k}`}
                    value={form[k]}
                    onChange={set(k)}
                    className={`h-11 bg-surface-sunken font-mono ${suffix ? 'pr-14' : 'text-sm'}`}
                    {...props}
                />
                {suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{suffix}</span>}
            </div>
            {errors[k] && <p className="text-xs text-danger">{errors[k]}</p>}
        </div>
    );

    return (
        <section className="panel p-5 sm:p-7">
            <h2 className="font-display text-xl font-semibold tracking-tight">Global protocol settings</h2>
            <p className="mt-1 text-sm text-muted-foreground">Edit any field. Only changed values are sent on-chain.</p>

            <div className="mt-6 grid gap-5 sm:grid-cols-3">
                {field('fee', 'Annual Fee', 'SOL', { type: 'number', min: 0, step: '0.01' })}
                {field('pct', 'Default Partner', '%', { type: 'number', min: 0, max: 100, step: '0.01' })}
                {field('rescue', 'Rescue Fee', '%', { type: 'number', min: 0, max: MAX_RESCUE_FEE_BPS / 100, step: '0.01' })}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
                Partners earn only from the annual fee. The rescue fee goes to the treasury and can never exceed 5%; the program rejects anything higher.
            </p>
            <div className="mt-5 space-y-5">
                {field('treasury', 'Treasury Wallet')}
                {field('admin', 'Admin Wallet')}
            </div>

            {!errors.fee && feeNum > HIGH_FEE_SOL && (
                <div className="mt-5 flex gap-3 rounded-lg border border-warning/30 bg-warning/[0.06] p-3 text-sm">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                    <p className="text-foreground/85">
                        That's an unusually high fee. Renewals debit it from every vault's balance once their year is up.
                    </p>
                </div>
            )}

            <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
                <button
                    type="button"
                    onClick={() => setForm(initial)}
                    disabled={changes.length === 0 && !hasErrors}
                    className="text-sm text-muted-foreground hover:text-foreground disabled:opacity-40"
                >
                    Reset to on-chain values
                </button>
                <button
                    onClick={() => setConfirmOpen(true)}
                    disabled={hasErrors || changes.length === 0 || busy}
                    className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50"
                >
                    Review {changes.length > 0 ? `${changes.length} change${changes.length > 1 ? 's' : ''}` : 'changes'}
                </button>
            </div>

            <AlertDialog open={confirmOpen} onOpenChange={(o) => !busy && setConfirmOpen(o)}>
                <AlertDialogContent className="border-border-strong bg-popover sm:max-w-lg">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="font-display text-xl tracking-tight">Confirm config changes</AlertDialogTitle>
                        <AlertDialogDescription>Double-check every value. These take effect on-chain right away.</AlertDialogDescription>
                    </AlertDialogHeader>

                    <ul className="space-y-3">
                        {changes.map((c) => (
                            <li key={c.key} className="rounded-lg border border-border bg-surface-sunken p-3">
                                <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{c.label}</p>
                                <div className={`mt-1.5 flex flex-wrap items-center gap-2 ${c.mono ? 'font-mono text-[12px]' : 'font-mono text-sm'}`}>
                                    <span className="break-all text-muted-foreground line-through decoration-danger/60">{c.from}</span>
                                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-primary" />
                                    <span className="break-all font-semibold text-foreground">{c.to}</span>
                                </div>
                            </li>
                        ))}
                    </ul>

                    {adminChanging && (
                        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-danger/40 bg-danger/[0.06] p-3 text-sm">
                            <Checkbox checked={ackAdmin} onCheckedChange={(v) => setAckAdmin(v === true)} className="mt-0.5" />
                            <span>
                                I control the new admin wallet. This wallet will <strong>lose admin access</strong> as soon as this
                                transaction confirms.
                            </span>
                        </label>
                    )}

                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
                        <button
                            onClick={submit}
                            disabled={busy || (adminChanging && !ackAdmin)}
                            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50"
                        >
                            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                            Sign & update
                        </button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </section>
    );
};

export default AdminUpdateForm;
