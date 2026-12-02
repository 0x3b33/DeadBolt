import { useMemo, useState, type ReactNode } from 'react';
import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import { KeyRound, RefreshCw, ShieldCheck } from 'lucide-react';
import AdminStatGrid from './AdminStatGrid';
import TrafficTrendChart from './TrafficTrendChart';
import type { ProtocolMonitorData } from '@/hooks/useProtocolMonitor';
import { useSiteAnalytics } from '@/hooks/useSiteAnalytics';
import type { ActionLabel, ErrorKind } from '@/lib/analytics';
import { explorerAddress, shortAddress } from '@/lib/constants';
import { cn } from '@/lib/utils';

const RANGES = [7, 30, 90] as const;

const FEATURE_NAMES: Record<ActionLabel, string> = {
    create_vault: 'Create vault',
    deposit: 'Deposit SOL',
    withdraw: 'Withdraw SOL',
    check_in: 'Check in (reset timer)',
    update_timeout: 'Change timer',
    kill_switch: 'Trigger kill switch',
    claim_expired: 'Claim expired vault',
    token_deposit: 'Deposit token',
    token_withdraw: 'Withdraw token',
    sweep_tokens: 'Sweep tokens',
    faucet: 'Faucet test SOL',
};

const ERROR_NAMES: Record<ErrorKind, string> = {
    rejected: 'User cancelled in wallet',
    insufficient_sol: 'Insufficient SOL',
    rpc_timeout: 'RPC timeout / expired blockhash',
    network: 'Network error / rate limited',
    simulation: 'Wallet simulation failed',
    program: 'Program rejected',
    not_live: 'Instruction not deployed',
    unknown: 'Unknown',
};

const PAGE_NAMES: Record<string, string> = { '/': 'Home', '/roadmap': 'Roadmap', '/partners': 'Partners' };

const n = (v: number | null | undefined, digits = 0) =>
    v == null ? '—' : Number(v).toLocaleString(undefined, { maximumFractionDigits: digits });
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');

const Section = ({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) => (
    <section>
        <div className="mb-2.5 flex items-baseline justify-between gap-3">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{title}</h3>
            {aside}
        </div>
        {children}
    </section>
);

const Empty = ({ children }: { children: ReactNode }) => (
    <p className="rounded-xl border border-dashed border-border px-5 py-6 text-center text-sm text-muted-foreground">{children}</p>
);

/** Horizontal bar list (pages, sources). */
const BarList = ({ rows }: { rows: { key: string; label: ReactNode; value: number; sub?: string }[] }) => {
    const max = Math.max(1, ...rows.map((r) => r.value));
    return (
        <div className="overflow-hidden rounded-xl border border-border bg-surface">
            {rows.map((r) => (
                <div key={r.key} className="relative border-b border-border px-5 py-2.5 last:border-b-0">
                    <span className="absolute inset-y-0 left-0 bg-primary/10" style={{ width: `${(r.value / max) * 100}%` }} aria-hidden />
                    <div className="relative flex items-center justify-between gap-4 text-sm">
                        <span className="truncate">{r.label}</span>
                        <span className="shrink-0 font-mono tabular-nums">
                            {r.value.toLocaleString()}
                            {r.sub && <span className="ml-2 text-[11px] text-muted-foreground">{r.sub}</span>}
                        </span>
                    </div>
                </div>
            ))}
        </div>
    );
};

/** Admin tab — anonymous website traffic, conversion, feature usage and failures (Supabase). */
const TrafficTab = ({ m }: { m: ProtocolMonitorData }) => {
    const [days, setDays] = useState<number>(30);
    const { data, loading, error, needsSignature, unlock, refresh } = useSiteAnalytics(days);

    // TVL comes straight from chain so it's always exact.
    const chain = useMemo(() => {
        const live = m.vaults.filter((v) => v.status !== 'swept');
        const lamports = live.reduce((s, v) => s + v.balanceLamports, 0);
        return { tvl: lamports / LAMPORTS_PER_SOL, avg: live.length ? lamports / live.length / LAMPORTS_PER_SOL : 0, count: live.length };
    }, [m.vaults]);

    if (needsSignature && !data) {
        return (
            <div className="mx-auto max-w-md rounded-xl border border-border bg-surface p-8 text-center">
                <KeyRound className="mx-auto h-6 w-6 text-primary" />
                <h3 className="mt-4 font-display text-xl font-semibold">Unlock traffic analytics</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Sign a short message to prove you're the protocol admin. It's free, sends no transaction, and lasts about 12 hours.
                </p>
                <button
                    onClick={unlock}
                    disabled={loading}
                    className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                >
                    {loading ? 'Verifying…' : 'Sign & unlock'}
                </button>
                {error && <p className="mt-3 text-xs text-danger">{error}</p>}
            </div>
        );
    }

    const t = data?.totals;
    const f = data?.funnel;
    const d = data?.deposits;
    const busy = loading && !data;

    return (
        <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                    <ShieldCheck className="h-3.5 w-3.5 text-safe" />
                    Anonymous: no IPs, cookies or wallet addresses stored. Visitor ids rotate monthly.
                </p>
                <div className="flex items-center gap-2">
                    <div className="flex rounded-lg border border-border p-0.5">
                        {RANGES.map((r) => (
                            <button
                                key={r}
                                onClick={() => setDays(r)}
                                className={cn(
                                    'rounded-md px-2.5 py-1 font-mono text-xs',
                                    days === r ? 'bg-surface-sunken text-foreground' : 'text-muted-foreground hover:text-foreground',
                                )}
                            >
                                {r}d
                            </button>
                        ))}
                    </div>
                    <button
                        onClick={refresh}
                        disabled={loading}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-foreground disabled:opacity-50"
                        aria-label="Refresh traffic"
                    >
                        <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
                    </button>
                </div>
            </div>

            {error && <p className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm text-danger">{error}</p>}

            <AdminStatGrid
                title={`Last ${days} days`}
                loading={busy}
                items={[
                    { label: 'Pageviews', value: n(t?.pageviews) },
                    { label: 'Unique visitors', value: n(t?.visitors), tone: 'primary' },
                    { label: 'Sessions', value: n(t?.sessions), hint: t?.sessions ? `${n((t.pageviews ?? 0) / t.sessions, 1)} pages / session` : undefined },
                    {
                        label: 'Visit → vault',
                        value: f ? pct(f.created, f.sessions) : '—',
                        tone: 'safe',
                        hint: f ? `${f.created} of ${f.sessions} sessions created a vault` : undefined,
                    },
                ]}
            />

            <Section title="Daily trend">{data ? <TrafficTrendChart daily={data.daily} /> : <div className="h-64 animate-pulse rounded-xl bg-surface" />}</Section>

            <div className="grid gap-8 lg:grid-cols-2">
                <Section title="Visits per page">
                    {data?.pages.length ? (
                        <BarList
                            rows={data.pages.map((p) => ({
                                key: p.path,
                                label: (
                                    <>
                                        {PAGE_NAMES[p.path] ?? p.path} <span className="ml-1 font-mono text-[11px] text-muted-foreground">{p.path}</span>
                                    </>
                                ),
                                value: p.views,
                                sub: `${p.visitors} uniq`,
                            }))}
                        />
                    ) : (
                        <Empty>{busy ? 'Loading…' : 'No pageviews yet.'}</Empty>
                    )}
                </Section>
                <Section title="Traffic sources">
                    {data?.sources.length ? (
                        <BarList rows={data.sources.map((s) => ({ key: s.source, label: <span className="capitalize">{s.source}</span>, value: s.sessions }))} />
                    ) : (
                        <Empty>{busy ? 'Loading…' : 'No sessions yet.'}</Empty>
                    )}
                </Section>
            </div>

            <Section title="Conversion funnel">
                <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
                    {[
                        { label: 'Sessions', value: f?.sessions ?? 0, of: f?.sessions ?? 0 },
                        { label: 'Wallet connected', value: f?.connected ?? 0, of: f?.sessions ?? 0 },
                        { label: 'Tried to create vault', value: f?.tried_create ?? 0, of: f?.connected ?? 0 },
                        { label: 'Vault created', value: f?.created ?? 0, of: f?.tried_create ?? 0 },
                    ].map((s, i) => (
                        <div key={s.label} className="bg-surface px-5 py-4">
                            <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                                {i + 1}. {s.label}
                            </p>
                            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums">{busy ? '…' : s.value.toLocaleString()}</p>
                            {i > 0 && <p className="mt-0.5 text-[11px] text-muted-foreground">{pct(s.value, s.of)} of previous step</p>}
                        </div>
                    ))}
                </div>
            </Section>

            <AdminStatGrid
                title="Deposits & TVL"
                items={[
                    { label: 'Total value locked', value: m.vaultsLoading && !m.vaults.length ? '…' : n(chain.tvl, 4), suffix: 'SOL', hint: `${chain.count} active vaults · live from chain`, tone: 'primary' },
                    { label: 'Avg vault balance', value: n(chain.avg, 4), suffix: 'SOL', hint: 'TVL ÷ active vaults' },
                    {
                        label: 'Avg initial deposit',
                        value: busy ? '…' : n(d?.avg_initial_sol, 4),
                        suffix: 'SOL',
                        hint: d?.median_initial_sol != null ? `Median ${n(d.median_initial_sol, 4)} SOL · ${d.vaults_created} vaults` : `In the last ${days} days`,
                    },
                    {
                        label: 'Avg top-up',
                        value: busy ? '…' : n(d?.avg_top_up_sol, 4),
                        suffix: 'SOL',
                        hint: d ? `${d.top_ups} deposits · ${n(d.total_sol, 2)} SOL in total` : undefined,
                    },
                ]}
            />

            <div className="grid gap-8 lg:grid-cols-2">
                <Section title="Feature usage">
                    {data?.features.length ? (
                        <div className="overflow-hidden rounded-xl border border-border bg-surface">
                            {data.features.map((x) => (
                                <div key={x.label} className="flex items-center justify-between gap-4 border-b border-border px-5 py-2.5 text-sm last:border-b-0">
                                    <span>{FEATURE_NAMES[x.label] ?? x.label}</span>
                                    <span className="flex shrink-0 items-center gap-3 font-mono text-xs tabular-nums">
                                        <span className="text-safe">{x.ok} ok</span>
                                        <span className={x.failed ? 'text-danger' : 'text-muted-foreground'}>{x.failed} failed</span>
                                    </span>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <Empty>{busy ? 'Loading…' : 'No vault actions recorded yet.'}</Empty>
                    )}
                </Section>

                <Section title="Failed transactions & drop-offs">
                    {data?.errors.length ? (
                        <div className="overflow-hidden rounded-xl border border-border bg-surface">
                            {data.errors.map((e) => (
                                <div key={`${e.label}:${e.error_kind}`} className="flex items-center justify-between gap-4 border-b border-border px-5 py-2.5 last:border-b-0">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm">{ERROR_NAMES[e.error_kind] ?? e.error_kind}</p>
                                        <p className="text-[11px] text-muted-foreground">
                                            on {FEATURE_NAMES[e.label] ?? e.label} · last {new Date(e.last_seen).toLocaleString()}
                                        </p>
                                    </div>
                                    <span className={cn('font-mono text-sm tabular-nums', e.error_kind === 'rejected' ? 'text-muted-foreground' : 'text-danger')}>
                                        {e.count}
                                    </span>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <Empty>{busy ? 'Loading…' : 'No failed transactions. Nice.'}</Empty>
                    )}
                </Section>
            </div>

            <Section title="Top partner referral codes" aside={<span className="text-[11px] text-muted-foreground">Ranked by vaults created</span>}>
                {data?.referrals.length ? (
                    <div className="overflow-x-auto rounded-xl border border-border bg-surface">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-border text-left text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                                    <th className="px-5 py-2.5 font-normal">Partner (?ref=)</th>
                                    <th className="px-5 py-2.5 text-right font-normal">Clicks</th>
                                    <th className="px-5 py-2.5 text-right font-normal">Wallet connects</th>
                                    <th className="px-5 py-2.5 text-right font-normal">Vaults created</th>
                                    <th className="px-5 py-2.5 text-right font-normal">Conversion</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.referrals.map((r) => (
                                    <tr key={r.ref_code} className="border-b border-border last:border-b-0">
                                        <td className="px-5 py-2.5">
                                            <a href={explorerAddress(r.ref_code)} target="_blank" rel="noreferrer" className="font-mono text-xs hover:text-primary">
                                                {shortAddress(r.ref_code, 5)}
                                            </a>
                                        </td>
                                        <td className="px-5 py-2.5 text-right font-mono tabular-nums">{r.clicks}</td>
                                        <td className="px-5 py-2.5 text-right font-mono tabular-nums">{r.connected}</td>
                                        <td className={cn('px-5 py-2.5 text-right font-mono tabular-nums', r.created && 'text-safe')}>{r.created}</td>
                                        <td className="px-5 py-2.5 text-right font-mono tabular-nums text-muted-foreground">{pct(r.created, r.clicks)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <Empty>{busy ? 'Loading…' : 'No visits from partner links yet.'}</Empty>
                )}
            </Section>
        </div>
    );
};

export default TrafficTab;
