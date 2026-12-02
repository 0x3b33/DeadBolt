import ActivityFeed from './ActivityFeed';
import AdminConfigOverview from './AdminConfigOverview';
import AdminUpdateForm from './AdminUpdateForm';
import ProgramUpgradeCard from './ProgramUpgradeCard';
import type { ProtocolMonitorData } from '@/hooks/useProtocolMonitor';
import type { ConfigView } from '@/lib/vaultTypes';

/** Tab 4 — on-chain event ledger, global settings, and program storage status. */
const LedgerConfigTab = ({ m, config }: { m: ProtocolMonitorData; config: ConfigView }) => (
    <div className="space-y-5">
        <ActivityFeed entries={m.activity} loading={m.activityLoading} error={m.activityError} hasMore={m.hasMore} onLoadMore={m.loadMore} />
        <div className="grid gap-5 lg:grid-cols-[1fr_1.15fr]">
            <AdminConfigOverview config={config} />
            <AdminUpdateForm config={config} />
        </div>
        <ProgramUpgradeCard />
    </div>
);

export default LedgerConfigTab;
