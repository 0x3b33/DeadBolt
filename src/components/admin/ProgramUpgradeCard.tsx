import { useCallback, useEffect, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import { CheckCircle2, ExternalLink, HardDrive, Loader2, RefreshCw, XCircle } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { ToastAction } from '@/components/ui/toast';
import { useToast } from '@/hooks/use-toast';
import { useDeadBolt } from '@/hooks/useDeadBolt';
import { explorerAddress, explorerTx, shortAddress } from '@/lib/constants';
import { extendCostLamports, extendProgramStorage, getProgramStorage, type ProgramStorageInfo } from '@/lib/programStorage';
import { cn } from '@/lib/utils';
import ProgramDeployPanel from './ProgramDeployPanel';

const DEFAULT_BYTES = 60_000;

/**
 * Program upgrade status: is `update_timeout` live, how big is ProgramData, and a one-click
 * "expand storage" (solana program extend) signed by the upgrade authority in the wallet.
 */
const ProgramUpgradeCard = () => {
    const { connection } = useConnection();
    const { publicKey, sendTransaction } = useWallet();
    const { readSdk } = useDeadBolt();
    const { toast } = useToast();

    const [live, setLive] = useState<boolean | null | undefined>(undefined);
    const [storage, setStorage] = useState<ProgramStorageInfo | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [bytes, setBytes] = useState(String(DEFAULT_BYTES));
    const [cost, setCost] = useState<number | null>(null);
    const [busy, setBusy] = useState(false);
    const [checking, setChecking] = useState(false);

    const load = useCallback(async () => {
        setChecking(true);
        setLoadError(null);
        const [liveRes, storageRes] = await Promise.allSettled([readSdk.isUpdateTimeoutLive(), getProgramStorage(connection)]);
        setLive(liveRes.status === 'fulfilled' ? liveRes.value : null);
        if (storageRes.status === 'fulfilled') setStorage(storageRes.value);
        else setLoadError(storageRes.reason instanceof Error ? storageRes.reason.message : 'Failed to read program storage');
        setChecking(false);
    }, [readSdk, connection]);

    useEffect(() => {
        load();
    }, [load]);

    const n = Number(bytes);
    const validBytes = Number.isInteger(n) && n > 0 && n <= 4_000_000;

    useEffect(() => {
        if (!storage || !validBytes) return setCost(null);
        let cancelled = false;
        extendCostLamports(connection, storage.dataLength, n)
            .then((c) => !cancelled && setCost(c))
            .catch(() => !cancelled && setCost(null));
        return () => {
            cancelled = true;
        };
    }, [connection, storage, n, validBytes]);

    const isAuthority = !!publicKey && storage?.upgradeAuthority === publicKey.toBase58();

    const extend = async () => {
        if (!publicKey || !validBytes) return;
        setBusy(true);
        const res = await extendProgramStorage(connection, publicKey, sendTransaction, n);
        setBusy(false);
        if (res.success && res.signature) {
            const sig = res.signature;
            toast({
                title: 'Program storage expanded',
                description: `+${n.toLocaleString()} bytes · ready for the in-place upgrade`,
                action: (
                    <ToastAction altText="View on Solscan" onClick={() => window.open(explorerTx(sig), '_blank', 'noopener')}>
                        View on Solscan
                    </ToastAction>
                ),
            });
            load();
        } else {
            toast({ title: "Couldn't expand storage", description: res.error, variant: 'destructive' });
        }
    };

    return (
        <section className="panel mt-5 p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2">
                        <HardDrive className="h-4 w-4 text-muted-foreground" />
                        <h2 className="font-display text-xl font-semibold tracking-tight">Program upgrade</h2>
                    </div>
                    <p className="mt-1 max-w-xl text-sm text-muted-foreground">
                        Upgrades keep the same program ID, config and vaults. A larger build needs more on-chain storage first.
                    </p>
                </div>
                <button
                    onClick={load}
                    disabled={checking}
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm text-muted-foreground hover:text-foreground disabled:opacity-50"
                >
                    <RefreshCw className={cn('h-3.5 w-3.5', checking && 'animate-spin')} /> Re-check
                </button>
            </div>

            <div
                className={cn(
                    'mt-5 flex items-center gap-2 rounded-lg border px-4 py-3 text-sm',
                    live === true && 'border-safe/40 bg-safe/[0.07]',
                    live === false && 'border-warning/40 bg-warning/[0.07]',
                    (live === null || live === undefined) && 'border-border bg-surface-sunken',
                )}
            >
                {live === undefined ? (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                ) : live ? (
                    <CheckCircle2 className="h-4 w-4 text-safe" />
                ) : (
                    <XCircle className={cn('h-4 w-4', live === false ? 'text-warning' : 'text-muted-foreground')} />
                )}
                <span>
                    <span className="font-mono">update_timeout</span>{' '}
                    {live === undefined
                        ? 'checking…'
                        : live
                          ? 'is live on-chain — Change Timer works.'
                          : live === false
                            ? 'is not live yet — the deployed program is the previous version.'
                            : "status couldn't be determined."}
                </span>
            </div>

            {loadError ? (
                <p className="mt-4 text-sm text-danger">{loadError}</p>
            ) : storage ? (
                <dl className="mt-4 grid gap-px overflow-hidden rounded-lg border border-border bg-border text-sm sm:grid-cols-3">
                    <div className="bg-surface px-4 py-3">
                        <dt className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Program storage</dt>
                        <dd className="mt-0.5 font-mono">{storage.dataLength.toLocaleString()} bytes</dd>
                    </div>
                    <div className="bg-surface px-4 py-3">
                        <dt className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Last deployed slot</dt>
                        <dd className="mt-0.5 font-mono">{storage.lastDeployedSlot.toLocaleString()}</dd>
                    </div>
                    <div className="bg-surface px-4 py-3">
                        <dt className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Upgrade authority</dt>
                        <dd className="mt-0.5 font-mono">
                            {storage.upgradeAuthority ? (
                                <a href={explorerAddress(storage.upgradeAuthority)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-primary">
                                    {shortAddress(storage.upgradeAuthority, 5)}
                                    <ExternalLink className="h-3 w-3" />
                                </a>
                            ) : (
                                'immutable'
                            )}
                        </dd>
                    </div>
                </dl>
            ) : null}

            {storage && (
                <div className="mt-5 flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <label htmlFor="extend-bytes" className="text-sm font-medium">
                            Expand storage by
                        </label>
                        <div className="mt-1.5 flex items-center gap-2">
                            <Input
                                id="extend-bytes"
                                type="number"
                                inputMode="numeric"
                                min={1}
                                value={bytes}
                                onChange={(e) => setBytes(e.target.value)}
                                className="h-10 w-36 bg-surface-sunken font-mono text-sm"
                            />
                            <span className="text-sm text-muted-foreground">bytes</span>
                        </div>
                        <p className="mt-1.5 text-xs text-muted-foreground">
                            Rent deposit:{' '}
                            <span className="font-mono text-foreground">{cost === null ? '—' : `${(cost / LAMPORTS_PER_SOL).toFixed(4)} SOL`}</span>
                            {!isAuthority && ' · connect the upgrade authority wallet to sign'}
                        </p>
                    </div>
                    <button
                        onClick={extend}
                        disabled={busy || !isAuthority || !validBytes}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50"
                    >
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <HardDrive className="h-4 w-4" />}
                        Expand program storage
                    </button>
                </div>
            )}

            <ProgramDeployPanel storage={storage} onDone={load} />
        </section>
    );
};

export default ProgramUpgradeCard;
