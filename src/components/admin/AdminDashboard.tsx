import { Suspense, lazy } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import LedgerConfigTab from './LedgerConfigTab';
import OverviewTab from './OverviewTab';
import PartnersTab from './PartnersTab';
import TrafficTab from './TrafficTab';
import VaultInspectorTable from './VaultInspectorTable';
import { useProtocolMonitor } from '@/hooks/useProtocolMonitor';
import { CLUSTER } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { ConfigView } from '@/lib/vaultTypes';

// Lazy: the investor pitch ships in its own chunk, downloaded only after the admin wallet check passes.
const InvestorVisionTab = lazy(() => import('./InvestorVisionTab'));

const TABS = [
    { value: 'overview', label: 'Overview' },
    { value: 'traffic', label: 'Traffic' },
    { value: 'vaults', label: 'Vaults' },
    { value: 'partners', label: 'Partners & Tiers' },
    { value: 'ledger', label: 'Ledger & Config' },
    { value: 'vision', label: 'Investor & VC Vision' },
] as const;

/** Admin tabs. On-chain data comes from useProtocolMonitor; Traffic comes from Supabase. */
const AdminDashboard = ({ config }: { config: ConfigView }) => {
    const m = useProtocolMonitor();

    return (
        <Tabs defaultValue="overview" className="space-y-6">
            <div className="flex flex-col gap-3 border-b border-border pb-3 sm:flex-row sm:items-center sm:justify-between">
                <TabsList className="h-auto flex-wrap justify-start gap-1 bg-transparent p-0">
                    {TABS.map((t) => (
                        <TabsTrigger
                            key={t.value}
                            value={t.value}
                            className="rounded-md px-3 py-1.5 text-sm text-muted-foreground data-[state=active]:bg-surface-sunken data-[state=active]:text-foreground data-[state=active]:shadow-none"
                        >
                            {t.label}
                            {t.value === 'vaults' && m.vaults.length > 0 && <span className="ml-1.5 font-mono text-[11px] opacity-60">{m.vaults.length}</span>}
                        </TabsTrigger>
                    ))}
                </TabsList>
                <div className="flex items-center gap-3">
                    <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">RPC · {CLUSTER}</span>
                    <button
                        onClick={m.refreshAll}
                        disabled={m.busy}
                        className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm text-muted-foreground hover:text-foreground disabled:opacity-50"
                    >
                        <RefreshCw className={cn('h-3.5 w-3.5', m.busy && 'animate-spin')} /> Refresh
                    </button>
                </div>
            </div>

            <TabsContent value="overview" className="mt-0">
                <OverviewTab m={m} config={config} />
            </TabsContent>
            <TabsContent value="traffic" className="mt-0">
                <TrafficTab m={m} />
            </TabsContent>
            <TabsContent value="vaults" className="mt-0">
                <VaultInspectorTable m={m} />
            </TabsContent>
            <TabsContent value="partners" className="mt-0">
                <PartnersTab m={m} config={config} />
            </TabsContent>
            <TabsContent value="ledger" className="mt-0">
                <LedgerConfigTab m={m} config={config} />
            </TabsContent>
            <TabsContent value="vision" className="mt-0">
                <Suspense
                    fallback={
                        <div className="panel flex items-center justify-center gap-3 py-16 text-muted-foreground">
                            <Loader2 className="h-5 w-5 animate-spin" /> Loading…
                        </div>
                    }
                >
                    <InvestorVisionTab />
                </Suspense>
            </TabsContent>
        </Tabs>
    );
};

export default AdminDashboard;
