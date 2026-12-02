import { useMemo } from 'react';
import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import AdminStatGrid from './AdminStatGrid';
import type { ProtocolMonitorData } from '@/hooks/useProtocolMonitor';
import { aggregateTokens, formatRaw, summarizeRevenue } from '@/lib/adminAnalytics';
import { explorerAddress, shortAddress } from '@/lib/constants';
import type { ConfigView } from '@/lib/vaultTypes';

const sol = (lamports: number, digits = 4) => (lamports / LAMPORTS_PER_SOL).toLocaleString(undefined, { maximumFractionDigits: digits });

/** Tab 1 — TVL, revenue and vault health, all from RPC. */
const OverviewTab = ({ m, config }: { m: ProtocolMonitorData; config: ConfigView }) => {
    const live = useMemo(() => m.vaults.filter((v) => v.status !== 'swept'), [m.vaults]);
    const tokenLocks = useMemo(() => aggregateTokens(m.tokens), [m.tokens]);
    const revenue = useMemo(() => summarizeRevenue(m.activity), [m.activity]);

    const lockedLamports = live.reduce((s, v) => s + v.balanceLamports, 0);
    const referred = m.vaults.filter((v) => v.partnerWallet).length;
    const direct = m.vaults.length - referred;
    const count = (s: string) => m.vaults.filter((v) => v.status === s).length;
    const expiring = count('expiring');
    const expired = count('expired');
    const swept = count('swept');
    const projected = live.length * config.annualFeeLamports;
    const vaultsLoading = m.vaultsLoading && m.vaults.length === 0;
    const feesLoading = m.activityLoading && m.activity.length === 0;

    const pctOf = (n: number) => (m.vaults.length ? `${Math.round((n / m.vaults.length) * 100)}%` : '0%');

    return (
        <div className="space-y-8">
            <section className="space-y-3">
                <AdminStatGrid
                    title="Total value locked"
                    loading={vaultsLoading}
                    cols={2}
                    items={[
                        { label: 'SOL locked (active vaults)', value: sol(lockedLamports), suffix: 'SOL', hint: `${live.length} vaults · spendable balance above rent` },
                        {
                            label: 'SPL tokens locked',
                            value: m.tokensLoading && !tokenLocks.length ? '…' : tokenLocks.length,
                            suffix: tokenLocks.length === 1 ? 'mint' : 'mints',
                            hint: `${tokenLocks.reduce((s, t) => s + t.vaults, 0)} vault token accounts with a balance`,
                        },
                    ]}
                />
                {tokenLocks.length > 0 && (
                    <div className="overflow-hidden rounded-xl border border-border">
                        {tokenLocks.map((t) => {
                            const meta = m.tokenMeta[t.mint];
                            return (
                                <div key={t.mint} className="flex items-center justify-between gap-4 border-b border-border bg-surface px-5 py-3 last:border-b-0">
                                    <div className="min-w-0">
                                        <p className="text-sm font-semibold">{meta?.symbol || shortAddress(t.mint, 4)}</p>
                                        <a href={explorerAddress(t.mint)} target="_blank" rel="noreferrer" className="font-mono text-[11px] text-muted-foreground hover:text-primary">
                                            {meta?.name ? `${meta.name} · ` : ''}
                                            {shortAddress(t.mint, 4)}
                                        </a>
                                    </div>
                                    <div className="text-right">
                                        <p className="font-mono text-sm tabular-nums">{formatRaw(t.raw, t.decimals)}</p>
                                        <p className="text-[11px] text-muted-foreground">
                                            in {t.vaults} vault{t.vaults > 1 ? 's' : ''}
                                        </p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>

            <AdminStatGrid
                title="Revenue & growth"
                items={[
                    {
                        label: 'Year-1 fees collected',
                        value: feesLoading ? '…' : sol(revenue.yearOne),
                        suffix: 'SOL',
                        hint: revenue.renewals ? `+ ${sol(revenue.renewals)} SOL from renewals` : 'No renewals processed yet',
                    },
                    {
                        label: 'Projected annual renewals',
                        value: sol(projected),
                        suffix: 'SOL',
                        hint: `${live.length} active × ${sol(config.annualFeeLamports)} SOL`,
                        tone: 'primary',
                    },
                    {
                        label: 'Rescue fees collected',
                        value: feesLoading ? '…' : sol(revenue.rescue, 6),
                        suffix: 'SOL',
                        hint: `${revenue.rescues} rescue${revenue.rescues === 1 ? '' : 's'} at ${config.rescueFeeBps / 100}% · treasury only`,
                    },
                    {
                        label: 'Direct vs partner',
                        value: vaultsLoading ? '…' : `${direct} : ${referred}`,
                        hint: `${pctOf(direct)} direct · ${pctOf(referred)} referred`,
                    },
                ]}
            />

            <AdminStatGrid
                title="Health & expiration radar"
                loading={vaultsLoading}
                items={[
                    { label: 'Active vaults', value: live.length - expired, tone: 'safe', hint: 'Not swept, deadline not passed' },
                    { label: 'Expiring in < 7 days', value: expiring, tone: expiring ? 'warning' : 'default', hint: 'Owner should check in soon' },
                    { label: 'Expired · unclaimed', value: expired, tone: expired ? 'danger' : 'default', hint: 'Backup wallet can claim now' },
                    { label: 'Swept vaults', value: swept, hint: 'Kill switch or claim completed' },
                ]}
            />

            {m.hasMore && (
                <p className="text-xs text-muted-foreground">
                    Fee totals cover the {m.activity.length.toLocaleString()} most recent events loaded. Load older history in the Ledger tab to include them.
                </p>
            )}
        </div>
    );
};

export default OverviewTab;
