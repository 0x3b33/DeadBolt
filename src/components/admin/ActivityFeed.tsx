import { useMemo, useState } from 'react';
import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import { ExternalLink, Loader2 } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { explorerAddress, explorerTx, shortAddress } from '@/lib/constants';
import type { ActivityEntry, ActivityType } from '@/lib/deadbolt';
import { cn } from '@/lib/utils';

const TYPE_STYLE: Record<ActivityType, string> = {
    VaultCreated: 'border-primary/40 bg-primary/10 text-primary',
    CheckedIn: 'border-safe/40 bg-safe/10 text-safe',
    TimeoutUpdated: 'border-primary/30 bg-surface-sunken text-primary',
    Deposit: 'border-safe/40 bg-safe/10 text-safe',
    OwnerWithdraw: 'border-border-strong bg-surface-sunken text-foreground',
    TriggerKillSwitch: 'border-danger/40 bg-danger/10 text-danger',
    ClaimExpiredVault: 'border-warning/40 bg-warning/10 text-warning',
    RenewalProcessed: 'border-primary/30 bg-primary/5 text-primary',
    SweepTokens: 'border-danger/30 bg-danger/5 text-danger',
    PartnerTierSet: 'border-primary/30 bg-surface-sunken text-primary',
    UpdateConfig: 'border-border-strong bg-surface-sunken text-muted-foreground',
    InitializeConfig: 'border-border-strong bg-surface-sunken text-muted-foreground',
    Failed: 'border-danger/40 bg-transparent text-danger',
    Other: 'border-border bg-transparent text-muted-foreground',
};

/** Badge labels use the on-chain Anchor event names. */
const LABEL: Record<ActivityType, string> = {
    VaultCreated: 'VaultCreated',
    CheckedIn: 'CheckedIn',
    TimeoutUpdated: 'TimeoutUpdated',
    Deposit: 'Deposited',
    OwnerWithdraw: 'Withdrawn',
    TriggerKillSwitch: 'KillSwitchTriggered',
    ClaimExpiredVault: 'VaultClaimed',
    RenewalProcessed: 'RenewalProcessed',
    SweepTokens: 'TokensSwept',
    PartnerTierSet: 'PartnerTierSet',
    UpdateConfig: 'UpdateConfig',
    InitializeConfig: 'InitializeConfig',
    Failed: 'Failed',
    Other: 'Other',
};

const FILTERS: ('all' | ActivityType)[] = [
    'all',
    'VaultCreated',
    'CheckedIn',
    'TimeoutUpdated',
    'Deposit',
    'OwnerWithdraw',
    'TriggerKillSwitch',
    'ClaimExpiredVault',
    'RenewalProcessed',
    'SweepTokens',
    'PartnerTierSet',
    'UpdateConfig',
    'Failed',
];

/** Exact to the lamport (9 decimals), trailing zeros trimmed. */
const sol = (lamports: number) => `${(lamports / LAMPORTS_PER_SOL).toLocaleString(undefined, { maximumFractionDigits: 9 })} SOL`;

const fmtTime = (t: number | null) =>
    t ? new Date(t * 1000).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';

const amountText = (e: ActivityEntry) => {
    const parts: string[] = [];
    if (e.amount !== null) parts.push(e.mint ? `${e.amount.toLocaleString()} raw · ${shortAddress(e.mint, 4)}` : sol(e.amount));
    if (e.feeLamports !== null) parts.push(`fee ${sol(e.feeLamports)}`);
    if (e.detail) parts.push(e.detail);
    return parts.join(' · ') || '—';
};

interface Props {
    entries: ActivityEntry[];
    loading: boolean;
    error: string | null;
    hasMore: boolean;
    onLoadMore: () => void;
}

const ActivityFeed = ({ entries, loading, error, hasMore, onLoadMore }: Props) => {
    const [filter, setFilter] = useState<'all' | ActivityType>('all');
    const rows = useMemo(() => (filter === 'all' ? entries : entries.filter((e) => e.type === filter)), [entries, filter]);
    const count = (f: 'all' | ActivityType) => (f === 'all' ? entries.length : entries.filter((e) => e.type === f).length);

    return (
        <section className="panel overflow-hidden">
            <div className="border-b border-border px-5 py-4 sm:px-6">
                <h3 className="font-display text-lg font-semibold tracking-tight">Live transaction ledger</h3>
                <p className="text-xs text-muted-foreground">Program signatures decoded from Anchor events. Amounts and fees are exact to the lamport.</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                    {FILTERS.map((f) => (
                        <button
                            key={f}
                            onClick={() => setFilter(f)}
                            className={cn(
                                'rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors',
                                filter === f ? 'border-primary/60 bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:text-foreground',
                            )}
                        >
                            {f === 'all' ? 'All' : LABEL[f]}
                            <span className="ml-1 font-mono opacity-70">{count(f)}</span>
                        </button>
                    ))}
                </div>
            </div>

            {error ? (
                <p className="px-6 py-10 text-center text-sm text-danger">{error}</p>
            ) : loading && entries.length === 0 ? (
                <p className="flex items-center justify-center gap-2 px-6 py-10 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Reading recent transactions…
                </p>
            ) : rows.length === 0 ? (
                <p className="px-6 py-10 text-center text-sm text-muted-foreground">No transactions of this type in the loaded range.</p>
            ) : (
                <div className="max-h-[560px] overflow-auto">
                    <Table>
                        <TableHeader className="sticky top-0 z-10 bg-surface">
                            <TableRow>
                                <TableHead>Timestamp</TableHead>
                                <TableHead>Event</TableHead>
                                <TableHead>Signer</TableHead>
                                <TableHead>Vault</TableHead>
                                <TableHead>Amount / Fee</TableHead>
                                <TableHead className="text-right">Tx</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {rows.map((e) => (
                                <TableRow key={e.id}>
                                    <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">{fmtTime(e.blockTime)}</TableCell>
                                    <TableCell>
                                        <span className={cn('whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold', TYPE_STYLE[e.type])}>
                                            {LABEL[e.type]}
                                        </span>
                                    </TableCell>
                                    <TableCell>
                                        {e.signer ? (
                                            <a href={explorerAddress(e.signer)} target="_blank" rel="noreferrer" className="font-mono text-xs hover:text-primary">
                                                {shortAddress(e.signer, 4)}
                                            </a>
                                        ) : (
                                            '—'
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        {e.vault ? (
                                            <a href={explorerAddress(e.vault)} target="_blank" rel="noreferrer" className="font-mono text-xs hover:text-primary">
                                                {shortAddress(e.vault, 4)}
                                            </a>
                                        ) : (
                                            <span className="text-xs text-muted-foreground">—</span>
                                        )}
                                    </TableCell>
                                    <TableCell className={cn('max-w-[280px] text-xs', e.type === 'Failed' ? 'text-danger' : 'font-mono')}>{amountText(e)}</TableCell>
                                    <TableCell className="text-right">
                                        <a
                                            href={explorerTx(e.signature)}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground hover:text-primary"
                                        >
                                            {e.signature.slice(0, 6)}…
                                            <ExternalLink className="h-3 w-3" />
                                        </a>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}

            {hasMore && !error && (
                <div className="border-t border-border px-5 py-3 text-center sm:px-6">
                    <button
                        onClick={onLoadMore}
                        disabled={loading}
                        className="inline-flex h-9 items-center gap-2 rounded-lg border border-border-strong px-4 text-sm hover:bg-accent disabled:opacity-50"
                    >
                        {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Load older transactions
                    </button>
                </div>
            )}
        </section>
    );
};

export default ActivityFeed;
