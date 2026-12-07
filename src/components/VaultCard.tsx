import { useEffect, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js';
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, DoorOpen, ExternalLink, FileText, Loader2, RotateCcw, Siren, Timer, Unlock } from 'lucide-react';
import CloseVaultDialog from './CloseVaultDialog';
import { MAX_VAULT_DEPOSIT_LAMPORTS, MAX_VAULT_DEPOSIT_SOL } from '@/lib/vaultLifecycle';
import ChangeTimerPanel from './ChangeTimerPanel';
import Countdown from './Countdown';
import AmountDialog from './AmountDialog';
import KillSwitchDialog from './KillSwitchDialog';
import VaultTokens from './VaultTokens';
import VaultTotalValue, { type VaultTokenValue } from './VaultTotalValue';
import FiatValue from './FiatValue';
import PriceTrend from './PriceTrend';
import ValuationReceiptDialog from './ValuationReceiptDialog';
import { useDeadBolt } from '@/hooks/useDeadBolt';
import { useFiat } from '@/hooks/useFiat';
import { useToast } from '@/hooks/use-toast';
import type { SweepTxData } from '@/lib/atomicSweep';
import {
    receiptFromChain,
    receiptFromExecution,
    type SweepKind,
    type SymbolResolver,
    type ValuationReceipt,
} from '@/lib/valuationReceipt';
import { explorerAddress, shortAddress, timeoutLabel } from '@/lib/constants';
import type { VaultRole, VaultView } from '@/lib/vaultTypes';
import { cn } from '@/lib/utils';

const ROLE_META: Record<VaultRole, { label: string; className: string }> = {
    owner: { label: 'Role: Owner', className: 'border-primary/40 bg-primary/10 text-primary' },
    backup: { label: 'Role: Backup Beneficiary', className: 'border-safe/40 bg-safe/10 text-safe' },
    safe: { label: 'Role: Safe Panic Wallet', className: 'border-danger/40 bg-danger/10 text-danger' },
};
const ROLE_ORDER: VaultRole[] = ['owner', 'backup', 'safe'];

const fmtDate = (ts: number) =>
    new Date(ts * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

const pad = (n: number) => String(n).padStart(2, '0');

/** Live "2d 04:12:09" until the deadline. */
const useRemaining = (deadline: number, active: boolean) => {
    const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
    useEffect(() => {
        if (!active) return;
        const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
        return () => clearInterval(id);
    }, [active]);
    const r = Math.max(0, deadline - now);
    const d = Math.floor(r / 86400);
    return `${d > 0 ? `${d}d ` : ''}${pad(Math.floor((r % 86400) / 3600))}:${pad(Math.floor((r % 3600) / 60))}:${pad(r % 60)}`;
};

const VaultCard = ({ vault }: { vault: VaultView }) => {
    const { publicKey } = useWallet();
    const { readSdk, config, walletBalance, pending, deposit, withdraw, checkIn, updateTimeout, triggerKillSwitch, claimExpired, closeVault } =
        useDeadBolt();
    const { toast } = useToast();
    const [receiptLoading, setReceiptLoading] = useState(false);
    const [dialog, setDialog] = useState<null | 'deposit' | 'withdraw' | 'kill' | 'claim' | 'close'>(null);
    const [timerOpen, setTimerOpen] = useState(false);
    const [receipt, setReceipt] = useState<ValuationReceipt | null>(null);
    const [vaultTokens, setVaultTokens] = useState<VaultTokenValue[]>([]);
    const { connection } = useConnection();
    const { refreshPrices } = useFiat();

    const me = publicKey?.toBase58();
    const isOwner = me === vault.owner;
    const isSafe = me === vault.safeWallet;
    const isBackup = me === vault.backupWallet;
    const sameWallet = vault.safeWallet === vault.backupWallet;
    const now = Math.floor(Date.now() / 1000);
    const deadline = vault.lastCheckIn + vault.timeoutSeconds;
    const [expired, setExpired] = useState(() => now > deadline);
    const remaining = useRemaining(deadline, vault.isActive && !expired);
    const timerLabel = timeoutLabel(vault.timeoutSeconds);

    // Flip to "expired" the moment the deadline passes so Claim enables without a refresh.
    useEffect(() => {
        const msLeft = deadline * 1000 - Date.now();
        setExpired(msLeft < 0);
        if (msLeft < 0 || !vault.isActive) return;
        const id = setTimeout(() => setExpired(true), Math.min(msLeft + 1000, 2_147_483_647));
        return () => clearTimeout(id);
    }, [deadline, vault.isActive]);

    const balanceSol = vault.balanceLamports / LAMPORTS_PER_SOL;
    // Per-vault locked terms win over the live global config (older vaults fall back to config).
    const feeLamports = vault.lockedAnnualFeeLamports ?? config?.annualFeeLamports ?? 150_000_000;
    const rescueBps = vault.lockedRescueFeeBps ?? config?.rescueFeeBps ?? 50;
    const feeSol = feeLamports / LAMPORTS_PER_SOL;
    const renewalDue = now > vault.paidUntil;
    const canCoverRenewal = vault.balanceLamports >= feeLamports;
    const lowRenewalBuffer = vault.isActive && vault.balanceLamports < feeLamports;
    const depositRoomSol = Math.max(0, (MAX_VAULT_DEPOSIT_LAMPORTS - vault.balanceLamports) / LAMPORTS_PER_SOL);
    const tokensHeld = vaultTokens.filter((t) => t.amount > 0).length;

    const busy = (action: string) => pending === `${vault.address}:${action}`;
    const anyBusy = pending?.startsWith(vault.address) ?? false;

    const roles = ROLE_ORDER.filter((r) => vault.roles.includes(r));

    const resolveSymbols: SymbolResolver = async (mints) => {
        const meta = await readSdk.getTokenMetadata(mints);
        return Object.fromEntries(Object.entries(meta).map(([mint, m]) => [mint, m.symbol]));
    };

    /**
     * Runs the sweep (SOL + all SPL tokens in one transaction where possible), then builds a private
     * valuation receipt from the confirmed transaction + fresh CoinGecko spot prices.
     */
    const executeSweep = async () => {
        const kind: SweepKind = dialog === 'claim' ? 'claim' : 'kill';
        const destination = kind === 'claim' ? vault.backupWallet : vault.safeWallet;
        const feeBps = rescueBps;
        let done: SweepTxData | null = null;

        const ok = kind === 'claim' ? await claimExpired(vault, (d) => (done = d)) : await triggerKillSwitch(vault, (d) => (done = d));
        const result = done as SweepTxData | null;
        if (!ok || !result) return ok;

        if (result.leftoverMints.length) {
            toast({
                title: `${result.leftoverMints.length} token${result.leftoverMints.length === 1 ? '' : 's'} still in the vault`,
                description: `${result.bundleNote ?? ''} Use "Sweep" on the vault card to move the rest.`.trim(),
            });
        }

        const prices = await refreshPrices(true);
        setReceipt(
            await receiptFromExecution({
                connection,
                kind,
                signature: result.signature,
                vault: vault.address,
                destination,
                treasury: config?.platformTreasury ?? null,
                spot: prices,
                pendingMints: result.leftoverMints,
                estimate: { grossSol: balanceSol, feeSol: (balanceSol * feeBps) / 10_000 },
                symbols: resolveSymbols,
            }),
        );
        return ok;
    };

    /** Reopen the receipt for a swept vault, rebuilt from on-chain history. */
    const openSavedReceipt = async () => {
        if (!vault.sweptTo) return;
        setReceiptLoading(true);
        try {
            const holdings = await readSdk.getTokenHoldings(new PublicKey(vault.address));
            const r = await receiptFromChain({
                connection,
                vault: vault.address,
                destination: vault.sweptTo,
                treasury: config?.platformTreasury ?? null,
                pendingMints: (holdings.data ?? []).filter((t) => t.amountRaw !== '0').map((t) => t.mint),
                symbols: resolveSymbols,
            });
            if (r) setReceipt(r);
            else toast({ title: 'Sweep transaction not found', description: "We couldn't find this vault's kill switch or claim in recent history.", variant: 'destructive' });
        } catch (e) {
            console.error('[DeadBolt] receipt rebuild failed', e);
            toast({ title: "Couldn't load the receipt", description: 'The network may be busy. Try again in a moment.', variant: 'destructive' });
        } finally {
            setReceiptLoading(false);
        }
    };

    return (
        <article
            className={cn(
                'panel relative overflow-hidden transition-colors',
                vault.isActive && expired && 'border-danger/40',
            )}
        >
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <span
                            className={cn(
                                'h-2 w-2 rounded-full',
                                vault.isActive ? (expired ? 'bg-danger' : 'bg-safe') : 'bg-muted-foreground',
                            )}
                        />
                        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                            {vault.isActive ? (expired ? 'Expired · ready to claim' : 'Active') : 'Swept · inactive'}
                        </span>
                    </div>
                    <a
                        href={explorerAddress(vault.address)}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1.5 font-mono text-sm hover:text-primary"
                    >
                        Vault {shortAddress(vault.address, 6)}
                        <ExternalLink className="h-3 w-3" />
                    </a>
                </div>
                <div className="flex flex-wrap gap-1.5">
                    {roles.map((r) => (
                        <span
                            key={r}
                            className={cn('rounded-md border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider', ROLE_META[r].className)}
                        >
                            {ROLE_META[r].label}
                        </span>
                    ))}
                </div>
            </div>

            {/* Body */}
            <div className={cn('grid gap-6 px-5 py-5 sm:px-6 md:grid-cols-[1.4fr_1fr]', !vault.isActive && 'opacity-70')}>
                <Countdown lastCheckIn={vault.lastCheckIn} timeoutSeconds={vault.timeoutSeconds} active={vault.isActive} />

                <div className="grid grid-cols-2 gap-4 md:grid-cols-1">
                    <div>
                        <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">Vault balance</p>
                        <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                            {balanceSol.toFixed(4)} <span className="text-sm text-muted-foreground">SOL</span>
                        </p>
                        <FiatValue sol={balanceSol} className="mt-0.5 block font-mono text-sm text-muted-foreground" />
                        <PriceTrend className="mt-2.5" />
                        <VaultTotalValue sol={balanceSol} tokens={vaultTokens} className="mt-3" />
                    </div>
                    <div>
                        <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                            {vault.isActive ? 'Subscription' : 'Swept to'}
                        </p>
                        {!vault.isActive ? (
                            <p className="mt-1 font-mono text-sm">{vault.sweptTo ? shortAddress(vault.sweptTo, 5) : '—'}</p>
                        ) : renewalDue ? (
                            <p className={cn('mt-1 text-sm font-medium', canCoverRenewal ? 'text-warning' : 'text-danger')}>
                                {canCoverRenewal ? 'Renewal due — auto-debits on next check-in' : 'Renewal due — top up vault'}
                            </p>
                        ) : (
                            <p className="mt-1 text-sm font-medium">
                                Paid until <span className="font-mono">{fmtDate(vault.paidUntil)}</span>
                            </p>
                        )}
                        {vault.isActive && (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                                Locked for life: <span className="font-mono">{feeSol} SOL/yr</span> ·{' '}
                                <span className="font-mono">{rescueBps / 100}%</span> rescue fee
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {lowRenewalBuffer && (
                <div role="status" className="mx-5 mb-4 flex gap-3 rounded-lg border border-warning/40 bg-warning/[0.07] p-3 text-xs leading-relaxed sm:mx-6">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                    <div>
                        <span className="mb-1 inline-flex rounded-full border border-warning/50 bg-warning/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-warning">
                            Low SOL renewal buffer
                        </span>
                        <p className="text-foreground/90">
                            Top up {feeSol} SOL before next annual renewal; note: a lapsed renewal NEVER blocks your Emergency Kill Switch or
                            90-Day Claim.
                        </p>
                    </div>
                </div>
            )}

            {/* SPL tokens held by the vault PDA */}
            <VaultTokens vault={vault} isOwner={isOwner} onHoldings={setVaultTokens} />

            {/* Wallet routing */}
            <dl className="grid gap-px border-y border-border bg-border text-sm sm:grid-cols-3">
                {(
                    [
                        ['Backup beneficiary', vault.backupWallet, `after ${timerLabel.toLowerCase().replace('-', ' ')} silence`],
                        ['Safe panic wallet', vault.safeWallet, sameWallet ? 'same as backup' : 'Emergency Kill Switch target'],
                        ['Last check-in', null, fmtDate(vault.lastCheckIn)],
                    ] as const
                ).map(([label, addr, hint]) => (
                    <div key={label} className="bg-surface px-5 py-3 sm:px-6">
                        <dt className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{label}</dt>
                        <dd className="mt-0.5 font-mono text-[13px]">
                            {addr ? (
                                <a href={explorerAddress(addr)} target="_blank" rel="noreferrer" className="hover:text-primary">
                                    {shortAddress(addr, 5)}
                                </a>
                            ) : (
                                hint
                            )}
                        </dd>
                        {addr && <p className="text-[11px] text-muted-foreground">{hint}</p>}
                    </div>
                ))}
            </dl>

            {/* Swept vault: reopen the valuation receipt any time */}
            {!vault.isActive && vault.sweptTo && (
                <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                        Rebuilt from the on-chain sweep with CoinGecko USD/GBP prices. Calculated in your browser, never stored by DeadBolt.
                    </p>
                    <button
                        type="button"
                        onClick={openSavedReceipt}
                        disabled={receiptLoading}
                        className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-60"
                    >
                        {receiptLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                        View Valuation &amp; Tax Receipt
                    </button>
                </div>
            )}

            {/* Inactive vault: owner can withdraw remaining SOL without fees */}
            {!vault.isActive && isOwner && (
                <div className="flex flex-col gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <p className="text-xs leading-relaxed text-muted-foreground">Close this vault to withdraw all remaining SOL to your Safe Wallet. 0% fee.</p>
                    <button
                        type="button"
                        onClick={() => setDialog('close')}
                        disabled={anyBusy}
                        className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface-raised px-4 text-sm font-medium transition hover:bg-accent disabled:opacity-50"
                    >
                        {busy('close') ? <Loader2 className="h-4 w-4 animate-spin" /> : <DoorOpen className="h-4 w-4" />}
                        Close Vault (Withdraw All SOL)
                    </button>
                </div>
            )}

            {/* Actions */}
            {vault.isActive && (
                <div className="space-y-4 px-5 py-4 sm:px-6">
                    {(isBackup || isSafe) && (
                        <div className={cn('grid gap-3', isBackup && isSafe && 'md:grid-cols-2')}>
                            {isBackup && (
                                <div className={cn('rounded-lg border p-4', expired ? 'border-safe/50 bg-safe/[0.07]' : 'border-border bg-surface-sunken')}>
                                    <p className="text-sm font-semibold">You're the backup beneficiary</p>
                                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                        {expired
                                            ? 'The owner missed their check-in. You can release the vault to your wallet now.'
                                            : 'If the owner stops checking in, you can claim everything when this timer ends.'}
                                    </p>
                                    <button
                                        onClick={() => setDialog('claim')}
                                        disabled={anyBusy || !expired}
                                        className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-safe px-4 text-sm font-bold text-safe-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-surface-raised disabled:text-muted-foreground"
                                    >
                                        {busy('claim') ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unlock className="h-4 w-4" />}
                                        {expired ? '90-Day Claim: Release to Me' : <span className="font-mono tabular-nums">90-Day Claim unlocks in {remaining}</span>}
                                    </button>
                                </div>
                            )}
                            {isSafe && (
                                <div className="rounded-lg border border-danger/40 bg-danger/[0.06] p-4">
                                    <p className="text-sm font-semibold">You're the safe panic wallet</p>
                                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                        If the owner's wallet is compromised, sweep everything to your wallet immediately.
                                    </p>
                                    <button
                                        onClick={() => setDialog('kill')}
                                        disabled={anyBusy}
                                        className="mt-3 inline-flex h-12 w-full animate-pulse-ring items-center justify-center gap-2 rounded-lg bg-danger px-4 text-sm font-bold uppercase tracking-[0.08em] text-danger-foreground shadow-danger transition hover:brightness-110 disabled:animate-none disabled:opacity-50"
                                    >
                                        {busy('kill') ? <Loader2 className="h-4 w-4 animate-spin" /> : <Siren className="h-4 w-4" />}
                                        Trigger Emergency Kill Switch
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    {isOwner && (
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                            <div className="flex flex-wrap gap-2">
                                <button
                                    onClick={() => checkIn(vault)}
                                    disabled={anyBusy}
                                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-safe px-4 text-sm font-semibold text-safe-foreground transition hover:brightness-110 disabled:opacity-50"
                                >
                                    {busy('checkin') ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                                    Reset {timerLabel} Timer
                                </button>
                                <button
                                    onClick={() => setDialog('deposit')}
                                    disabled={anyBusy}
                                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-border-strong bg-surface-raised px-4 text-sm font-medium transition hover:bg-accent disabled:opacity-50"
                                >
                                    <ArrowDownToLine className="h-4 w-4" /> Deposit
                                </button>
                                <button
                                    onClick={() => setDialog('withdraw')}
                                    disabled={anyBusy || vault.balanceLamports <= 0}
                                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-border-strong bg-surface-raised px-4 text-sm font-medium transition hover:bg-accent disabled:opacity-50"
                                >
                                    <ArrowUpFromLine className="h-4 w-4" /> Withdraw
                                </button>
                                <button
                                    onClick={() => setTimerOpen((o) => !o)}
                                    disabled={anyBusy && !busy('timeout')}
                                    aria-expanded={timerOpen}
                                    className={cn(
                                        'inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium transition hover:bg-accent disabled:opacity-50',
                                        timerOpen ? 'border-primary/60 bg-primary/10 text-primary' : 'border-border-strong bg-surface-raised',
                                    )}
                                >
                                    <Timer className="h-4 w-4" /> Change Timer
                                </button>
                                <button
                                    onClick={() => setDialog('close')}
                                    disabled={anyBusy}
                                    title="Send 100% of SOL + storage rent to your Safe Cold Wallet with 0% fee and close this vault"
                                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-border-strong px-4 text-sm font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground disabled:opacity-50"
                                >
                                    {busy('close') ? <Loader2 className="h-4 w-4 animate-spin" /> : <DoorOpen className="h-4 w-4" />}
                                    Close Vault
                                </button>
                                {expired && (
                                    <button
                                        onClick={() => setDialog('claim')}
                                        disabled={anyBusy}
                                        title="Release funds to the backup wallet"
                                        className="inline-flex h-10 items-center gap-2 rounded-lg border border-border-strong px-4 text-sm font-medium transition hover:bg-accent disabled:opacity-40"
                                    >
                                        {busy('claim') ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unlock className="h-4 w-4" />}
                                        Release to Backup
                                    </button>
                                )}
                            </div>
                            <button
                                onClick={() => setDialog('kill')}
                                disabled={anyBusy}
                                className="inline-flex h-11 animate-pulse-ring items-center justify-center gap-2 rounded-lg bg-danger px-5 text-sm font-bold uppercase tracking-[0.12em] text-danger-foreground shadow-danger transition hover:brightness-110 disabled:animate-none disabled:opacity-50"
                            >
                                {busy('kill') ? <Loader2 className="h-4 w-4 animate-spin" /> : <Siren className="h-4 w-4" />}
                                Emergency Kill Switch
                            </button>
                        </div>
                    )}

                    {isOwner && timerOpen && (
                        <ChangeTimerPanel
                            currentSeconds={vault.timeoutSeconds}
                            busy={busy('timeout')}
                            onConfirm={(s) => updateTimeout(vault, s)}
                            onClose={() => setTimerOpen(false)}
                        />
                    )}
                </div>
            )}

            <AmountDialog
                open={dialog === 'deposit'}
                onOpenChange={(o) => setDialog(o ? 'deposit' : null)}
                title="Deposit SOL"
                description={`Adds SOL to this vault and resets your check-in timer. V1 vaults hold up to ${MAX_VAULT_DEPOSIT_SOL} SOL.`}
                maxSol={Math.min(depositRoomSol, Math.max(0, walletBalance / LAMPORTS_PER_SOL - 0.01))}
                maxLabel={depositRoomSol < walletBalance / LAMPORTS_PER_SOL - 0.01 ? 'Room under 10 SOL cap' : 'Wallet balance'}
                confirmLabel="Deposit"
                busy={busy('deposit')}
                onConfirm={(sol) => deposit(vault, sol)}
            />
            <AmountDialog
                open={dialog === 'withdraw'}
                onOpenChange={(o) => setDialog(o ? 'withdraw' : null)}
                title="Withdraw SOL"
                description={`For your protection, all normal withdrawals and vault closures route directly to your immutable Safe Cold Wallet (${shortAddress(vault.safeWallet, 4)}${sameWallet ? ', which is also your backup wallet' : ''}) with 0% protocol fee.${renewalDue ? ' Your annual renewal is due and will be debited from the vault first.' : ''}`}
                maxSol={Math.max(0, (vault.balanceLamports - (renewalDue && canCoverRenewal ? feeLamports : 0)) / LAMPORTS_PER_SOL)}
                maxLabel="Withdrawable"
                confirmLabel="Withdraw"
                busy={busy('withdraw')}
                onConfirm={(sol) => withdraw(vault, sol)}
            />
            <KillSwitchDialog
                open={dialog === 'kill' || dialog === 'claim'}
                onOpenChange={(o) => !o && setDialog(null)}
                mode={dialog === 'claim' ? 'claim' : 'kill'}
                destination={dialog === 'claim' ? vault.backupWallet : vault.safeWallet}
                balanceSol={balanceSol}
                busy={busy('kill') || busy('claim')}
                feeBps={rescueBps}
                onConfirm={executeSweep}
            />
            <CloseVaultDialog
                open={dialog === 'close'}
                onOpenChange={(o) => setDialog(o ? 'close' : null)}
                balanceSol={balanceSol}
                safeWallet={vault.safeWallet}
                safeIsBackup={sameWallet}
                tokensHeld={tokensHeld}
                busy={busy('close')}
                onConfirm={() => closeVault(vault)}
            />
            <ValuationReceiptDialog receipt={receipt} onClose={() => setReceipt(null)} />
        </article>
    );
};

export default VaultCard;
