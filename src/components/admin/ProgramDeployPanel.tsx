import { useCallback, useEffect, useRef, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import { CheckCircle2, ExternalLink, FileUp, Loader2, Rocket, Trash2, XCircle } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { explorerTx } from '@/lib/constants';
import type { ProgramStorageInfo } from '@/lib/programStorage';
import {
    NeedsFundsError,
    UpgradeError,
    abandonUpload,
    createUploadBuffer,
    estimateUpgradeCost,
    fetchBundledBinary,
    finalizeUpgrade,
    fundUploader,
    loadSession,
    readBinary,
    uploadToBuffer,
    type ProgramBinary,
    type UpgradeResult,
    type UpgradeSession,
} from '@/lib/programUpgrade';
import { cn } from '@/lib/utils';

type Phase = 'idle' | 'creating' | 'uploading' | 'finalizing' | 'done' | 'error';

const sol = (lamports: number) => `${(lamports / LAMPORTS_PER_SOL).toFixed(4)} SOL`;

/**
 * Upgrade the program in place, signed by the upgrade-authority wallet (2 signatures).
 * Shows .so size vs on-chain capacity up front and prints the exact on-chain result.
 */
const ProgramDeployPanel = ({ storage, onDone }: { storage: ProgramStorageInfo | null; onDone: () => void }) => {
    const { connection } = useConnection();
    const { publicKey, sendTransaction } = useWallet();
    const { toast } = useToast();
    const fileRef = useRef<HTMLInputElement>(null);

    const [bin, setBin] = useState<ProgramBinary | null>(null);
    const [binError, setBinError] = useState<string | null>(null);
    const [cost, setCost] = useState<{ rent: number; feeBudget: number; chunks: number } | null>(null);
    const [walletLamports, setWalletLamports] = useState<number | null>(null);
    const [session, setSession] = useState<UpgradeSession | null>(() => loadSession());
    const [phase, setPhase] = useState<Phase>('idle');
    const [progress, setProgress] = useState<{ done: number; total: number; round: number } | null>(null);
    const [result, setResult] = useState<UpgradeResult | null>(null);
    const [failure, setFailure] = useState<{ message: string; logs: string[] } | null>(null);
    const [cancelling, setCancelling] = useState(false);

    useEffect(() => {
        fetchBundledBinary()
            .then(setBin)
            .catch((e) => setBinError(e instanceof Error ? e.message : String(e)));
    }, []);

    useEffect(() => {
        if (!bin) return;
        estimateUpgradeCost(connection, bin.bytes.length).then(setCost).catch(() => setCost(null));
    }, [connection, bin]);

    const refreshBalance = useCallback(() => {
        if (!publicKey) return setWalletLamports(null);
        connection.getBalance(publicKey, 'confirmed').then(setWalletLamports).catch(() => setWalletLamports(null));
    }, [connection, publicKey]);
    useEffect(refreshBalance, [refreshBalance]);

    const running = phase === 'creating' || phase === 'uploading' || phase === 'finalizing';
    useEffect(() => {
        if (!running) return;
        const warn = (e: BeforeUnloadEvent) => e.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [running]);

    const isAuthority = !!publicKey && storage?.upgradeAuthority === publicKey.toBase58();
    const size = bin?.bytes.length ?? 0;
    const capacity = storage?.dataLength ?? 0;
    const capacityOk = !!bin && !!storage && capacity >= size;
    const resumable = !!session && !!bin && session.sha256 === bin.sha256;
    const needLamports = cost ? cost.rent + cost.feeBudget + 10_000_000 : 0;
    const fundsOk = resumable || (walletLamports !== null && walletLamports >= needLamports);
    const sbpfOk = !!bin && bin.sbpfDeployable;
    const canRun = isAuthority && capacityOk && sbpfOk && fundsOk && !running && !!cost;

    const pickFile = async (file: File | undefined) => {
        if (!file) return;
        try {
            setBin(await readBinary(new Uint8Array(await file.arrayBuffer()), file.name));
            setBinError(null);
        } catch (e) {
            setBinError(e instanceof Error ? e.message : String(e));
        }
    };

    const run = async () => {
        if (!publicKey || !bin) return;
        setResult(null);
        setFailure(null);
        try {
            let s = resumable ? session : null;
            if (!s) {
                if (session) throw new UpgradeError('A saved upload for a different build exists. Cancel it first to reclaim its deposit.');
                setPhase('creating');
                s = await createUploadBuffer(connection, publicKey, sendTransaction, bin);
                setSession(s);
            }
            setPhase('uploading');
            const onProgress = (done: number, total: number, round: number) => setProgress({ done, total, round });
            try {
                await uploadToBuffer(connection, s, bin, onProgress);
            } catch (e) {
                if (!(e instanceof NeedsFundsError)) throw e;
                await fundUploader(connection, publicKey, sendTransaction, s, e.lamports);
                await uploadToBuffer(connection, s, bin, onProgress);
            }
            setPhase('finalizing');
            const res = await finalizeUpgrade(connection, publicKey, sendTransaction, s);
            setResult(res);
            setSession(null);
            setPhase('done');
            toast({ title: 'Program upgraded on devnet', description: res.signature.slice(0, 20) + '…' });
            onDone();
        } catch (e) {
            console.error('[DeadBolt] upgrade failed', e);
            const logs = e instanceof UpgradeError ? e.logs : [];
            const raw = e instanceof Error ? e.message : String(e);
            const sbpf = logs.some((l) => l.includes('sbpf_version'));
            setFailure({
                message: sbpf
                    ? `${raw} — the build targets an SBPF version this cluster rejects. Rebuild with \`cargo build-sbf --arch v3\` and upload that .so.`
                    : raw,
                logs,
            });
            setSession(loadSession());
            setPhase('error');
        } finally {
            refreshBalance();
        }
    };

    const cancel = async () => {
        if (!publicKey) return;
        setCancelling(true);
        try {
            const sig = await abandonUpload(connection, publicKey, sendTransaction);
            setSession(null);
            setProgress(null);
            toast({ title: 'Saved upload cancelled', description: sig ? 'Buffer deposit returned to your wallet.' : 'Nothing left on-chain.' });
        } catch (e) {
            toast({ title: "Couldn't cancel the upload", description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
        } finally {
            setCancelling(false);
            refreshBalance();
        }
    };

    const stepLabel: Record<Phase, string> = {
        idle: '',
        creating: 'Approve 1 of 2 in your wallet: creating the upload buffer…',
        uploading: 'Uploading the build (no wallet popups)…',
        finalizing: 'Approve 2 of 2 in your wallet: upgrading the program…',
        done: '',
        error: '',
    };

    return (
        <div className="mt-5 border-t border-border pt-5">
            <div className="flex items-center gap-2">
                <Rocket className="h-4 w-4 text-muted-foreground" />
                <h3 className="font-display text-lg font-semibold tracking-tight">Deploy upgrade from this wallet</h3>
            </div>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
                Same program ID, config and vaults. Two wallet approvals: one to create a temporary upload buffer, one to run the upgrade. The buffer
                deposit comes back to your wallet when it finishes.
            </p>

            <dl className="mt-4 grid gap-px overflow-hidden rounded-lg border border-border bg-border text-sm sm:grid-cols-3">
                <div className="bg-surface px-4 py-3">
                    <dt className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">.so size</dt>
                    <dd className="mt-0.5 font-mono">{bin ? `${size.toLocaleString()} bytes` : binError ? '—' : 'loading…'}</dd>
                </div>
                <div className="bg-surface px-4 py-3">
                    <dt className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Program capacity</dt>
                    <dd className="mt-0.5 font-mono">{storage ? `${capacity.toLocaleString()} bytes` : '—'}</dd>
                </div>
                <div className="bg-surface px-4 py-3">
                    <dt className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{capacityOk || !bin ? 'Headroom' : 'Shortfall'}</dt>
                    <dd className={cn('mt-0.5 font-mono', bin && storage && (capacityOk ? 'text-safe' : 'text-danger'))}>
                        {bin && storage ? `${Math.abs(capacity - size).toLocaleString()} bytes` : '—'}
                    </dd>
                </div>
            </dl>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="min-w-0 break-all">
                    {bin ? (
                        <>
                            {bin.source} · SHA-256 <span className="font-mono text-foreground">{bin.sha256.slice(0, 16)}…</span> · SBPF{' '}
                            <span className={cn('font-mono', bin.sbpfDeployable ? 'text-safe' : 'text-danger')}>{bin.sbpfVersion}</span>
                        </>
                    ) : (
                        binError && <span className="text-danger">{binError}</span>
                    )}
                </span>
                <button type="button" onClick={() => fileRef.current?.click()} disabled={running} className="inline-flex items-center gap-1 hover:text-foreground disabled:opacity-50">
                    <FileUp className="h-3.5 w-3.5" /> Use a different .so
                </button>
                <input ref={fileRef} type="file" accept=".so" className="hidden" onChange={(e) => pickFile(e.target.files?.[0])} />
            </div>

            {cost && !resumable && (
                <p className="mt-2 text-xs text-muted-foreground">
                    Needs <span className="font-mono text-foreground">{sol(needLamports)}</span> in your wallet: {sol(cost.rent)} refundable buffer deposit +{' '}
                    {sol(cost.feeBudget)} upload fees for {cost.chunks.toLocaleString()} chunks (unused fees are returned).
                    {walletLamports !== null && (
                        <>
                            {' '}
                            Wallet: <span className={cn('font-mono', fundsOk ? 'text-foreground' : 'text-danger')}>{sol(walletLamports)}</span>
                        </>
                    )}
                </p>
            )}

            {!isAuthority && storage && <p className="mt-2 text-xs text-warning">Connect the upgrade authority wallet to deploy.</p>}
            {bin && !bin.sbpfDeployable && (
                <div className="mt-2 rounded-md border border-danger/40 bg-danger/[0.05] p-3 text-xs leading-relaxed">
                    <p className="font-medium text-danger">This build is SBPF {bin.sbpfVersion}, which devnet rejects ("sbpf_version … not enabled").</p>
                    <p className="mt-1 text-muted-foreground">
                        Rebuild locally from <span className="font-mono">contracts/</span> with{' '}
                        <span className="font-mono text-foreground">cargo build-sbf --arch v3 --manifest-path programs/workspace/Cargo.toml --sbf-out-dir target/deploy</span>,
                        then choose that file with “Use a different .so”.
                    </p>
                </div>
            )}
            {bin && storage && !capacityOk && (
                <p className="mt-2 text-xs text-danger">Expand program storage by at least {(size - capacity).toLocaleString()} bytes first.</p>
            )}

            {session && !running && (
                <div className="mt-4 flex flex-col gap-3 rounded-lg border border-warning/40 bg-warning/[0.06] p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                    <span>
                        {resumable
                            ? 'An unfinished upload of this build is saved. Resume skips chunks that already landed.'
                            : 'A saved upload for a different build is holding a deposit. Cancel it to get the SOL back.'}
                    </span>
                    <button
                        type="button"
                        onClick={cancel}
                        disabled={cancelling || !publicKey}
                        className="inline-flex h-9 shrink-0 items-center gap-2 rounded-md border border-border-strong px-3 font-medium hover:bg-accent disabled:opacity-50"
                    >
                        {cancelling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                        Cancel & reclaim deposit
                    </button>
                </div>
            )}

            <button
                type="button"
                onClick={run}
                disabled={!canRun}
                className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50 sm:w-auto"
            >
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
                {resumable ? 'Resume upload & upgrade' : 'Upgrade program on devnet'}
            </button>

            {running && (
                <div className="mt-4 space-y-2">
                    <p className="text-sm">{stepLabel[phase]}</p>
                    {phase === 'uploading' && progress && (
                        <>
                            <Progress value={(progress.done / progress.total) * 100} className="h-2" />
                            <p className="font-mono text-xs text-muted-foreground">
                                {progress.done.toLocaleString()} / {progress.total.toLocaleString()} chunks · pass {progress.round}. Keep this tab open.
                            </p>
                        </>
                    )}
                </div>
            )}

            {(result || failure) && (
                <div
                    className={cn(
                        'mt-4 rounded-lg border p-4 text-sm',
                        result ? 'border-safe/40 bg-safe/[0.06]' : 'border-danger/40 bg-danger/[0.05]',
                    )}
                >
                    <p className="flex items-center gap-2 font-semibold">
                        {result ? <CheckCircle2 className="h-4 w-4 text-safe" /> : <XCircle className="h-4 w-4 text-danger" />}
                        Deploy result: {result ? 'upgrade confirmed' : 'failed'}
                    </p>
                    {result ? (
                        <a
                            href={explorerTx(result.signature)}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2 inline-flex items-center gap-1 break-all font-mono text-xs text-primary hover:underline"
                        >
                            {result.signature} <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                    ) : (
                        <p className="mt-2 break-words font-mono text-xs">{failure?.message}</p>
                    )}
                    {(result?.logs.length || failure?.logs.length) ? (
                        <pre className="mt-3 max-h-56 overflow-auto rounded-md bg-surface-sunken p-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
                            {(result?.logs ?? failure?.logs ?? []).join('\n')}
                        </pre>
                    ) : null}
                </div>
            )}
        </div>
    );
};

export default ProgramDeployPanel;
