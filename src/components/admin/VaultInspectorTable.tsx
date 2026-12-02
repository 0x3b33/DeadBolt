import { useEffect, useMemo, useState } from 'react';
import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import { ExternalLink, Loader2, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { AdminVaultStatus, ProtocolMonitorData } from '@/hooks/useProtocolMonitor';
import { formatRaw } from '@/lib/adminAnalytics';
import { explorerAddress, shortAddress } from '@/lib/constants';
import { cn } from '@/lib/utils';

const STATUS: Record<AdminVaultStatus, { label: string; cls: string }> = {
    active: { label: 'Active', cls: 'border-safe/40 bg-safe/10 text-safe' },
    expiring: { label: 'Expiring', cls: 'border-warning/40 bg-warning/10 text-warning' },
    expired: { label: 'Expired', cls: 'border-danger/40 bg-danger/10 text-danger' },
    swept: { label: 'Swept', cls: 'border-border-strong bg-surface-sunken text-muted-foreground' },
};

const FILTERS: ('all' | AdminVaultStatus)[] = ['all', 'active', 'expiring', 'expired', 'swept'];

const countdown = (secs: number) => {
    const s = Math.abs(secs);
    const d = Math.floor(s / 86_400);
    const h = Math.floor((s % 86_400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const text = d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m ${Math.floor(s % 60)}s`;
    return secs >= 0 ? `${text} left` : `${text} overdue`;
};

const Addr = ({ a, label }: { a: string; label?: string }) => (
    <a href={explorerAddress(a)} target="_blank" rel="noreferrer" className="font-mono text-xs hover:text-primary">
        {label && <span className="mr-1 text-muted-foreground">{label}</span>}
        {shortAddress(a, 4)}
    </a>
);

/** Tab 2 — every Vault PDA, searchable by address/wallet/ID and filterable by status. */
const VaultInspectorTable = ({ m }: { m: ProtocolMonitorData }) => {
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<'all' | AdminVaultStatus>('all');
    const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));

    useEffect(() => {
        const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
        return () => clearInterval(id);
    }, []);

    const rows = useMemo(() => {
        const q = query.trim().toLowerCase();
        return m.vaults
            .filter((v) => filter === 'all' || v.status === filter)
            .filter(
                (v) =>
                    !q ||
                    [v.address, v.vaultId, v.owner, v.backupWallet, v.safeWallet, v.partnerWallet ?? ''].some((f) => f.toLowerCase().includes(q)),
            )
            .sort((a, b) => a.deadline - b.deadline);
    }, [m.vaults, query, filter]);

    const count = (f: 'all' | AdminVaultStatus) => (f === 'all' ? m.vaults.length : m.vaults.filter((v) => v.status === f).length);

    return (
        <section className="panel overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap gap-1.5">
                    {FILTERS.map((f) => (
                        <button
                            key={f}
                            onClick={() => setFilter(f)}
                            className={cn(
                                'rounded-md border px-2.5 py-1 text-[11px] font-medium capitalize transition-colors',
                                filter === f ? 'border-primary/60 bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:text-foreground',
                            )}
                        >
                            {f}
                            <span className="ml-1 font-mono opacity-70">{count(f)}</span>
                        </button>
                    ))}
                </div>
                <div className="relative w-full lg:w-80">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search vault, ID, owner, backup, safe…"
                        className="h-9 bg-surface-sunken pl-8 font-mono text-xs"
                    />
                </div>
            </div>

            {m.vaultsError ? (
                <p className="px-6 py-10 text-center text-sm text-danger">{m.vaultsError}</p>
            ) : m.vaultsLoading && m.vaults.length === 0 ? (
                <p className="flex items-center justify-center gap-2 px-6 py-10 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Scanning vault accounts…
                </p>
            ) : rows.length === 0 ? (
                <p className="px-6 py-10 text-center text-sm text-muted-foreground">No vaults match.</p>
            ) : (
                <div className="max-h-[640px] overflow-auto">
                    <Table>
                        <TableHeader className="sticky top-0 z-10 bg-surface">
                            <TableRow>
                                <TableHead>Vault ID</TableHead>
                                <TableHead>Owner</TableHead>
                                <TableHead>Backup / Safe</TableHead>
                                <TableHead>Balances</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Solscan</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {rows.map((v) => {
                                const tokens = m.tokens[v.address] ?? [];
                                return (
                                    <TableRow key={v.address}>
                                        <TableCell className="font-mono text-xs">
                                            #{v.vaultId}
                                            {v.partnerWallet && <p className="text-[10px] text-primary">via {shortAddress(v.partnerWallet, 4)}</p>}
                                        </TableCell>
                                        <TableCell>
                                            <Addr a={v.owner} />
                                        </TableCell>
                                        <TableCell className="space-y-0.5">
                                            <div>
                                                <Addr a={v.backupWallet} label="B" />
                                            </div>
                                            <div>
                                                <Addr a={v.safeWallet} label="S" />
                                            </div>
                                        </TableCell>
                                        <TableCell className="font-mono text-xs tabular-nums">
                                            {(v.balanceLamports / LAMPORTS_PER_SOL).toLocaleString(undefined, { maximumFractionDigits: 4 })} SOL
                                            {tokens.map((t) => (
                                                <p key={t.mint} className="text-[11px] text-muted-foreground">
                                                    {formatRaw(BigInt(t.amountRaw), t.decimals)} {m.tokenMeta[t.mint]?.symbol || shortAddress(t.mint, 3)}
                                                </p>
                                            ))}
                                        </TableCell>
                                        <TableCell>
                                            <span className={cn('whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold', STATUS[v.status].cls)}>
                                                {STATUS[v.status].label}
                                            </span>
                                            {v.status !== 'swept' && (
                                                <p className={cn('mt-1 font-mono text-[11px] tabular-nums', v.status === 'expired' ? 'text-danger' : 'text-muted-foreground')}>
                                                    {countdown(v.deadline - now)}
                                                </p>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <a
                                                href={explorerAddress(v.address)}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground hover:text-primary"
                                            >
                                                {shortAddress(v.address, 4)}
                                                <ExternalLink className="h-3 w-3" />
                                            </a>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </div>
            )}
        </section>
    );
};

export default VaultInspectorTable;
