import { useMemo, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import { Loader2, RefreshCw, ShieldOff } from 'lucide-react';
import VaultCard from './VaultCard';
import FaucetButton from './FaucetButton';
import CoinGeckoAttribution from './CoinGeckoAttribution';
import { useDeadBolt } from '@/hooks/useDeadBolt';
import type { VaultRole } from '@/lib/vaultTypes';
import { cn } from '@/lib/utils';

type Filter = 'all' | VaultRole;

const FILTERS: { key: Filter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'owner', label: 'Owner' },
    { key: 'backup', label: 'Backup Beneficiary' },
    { key: 'safe', label: 'Safe Panic Wallet' },
];

const VaultDashboard = ({ onCreate }: { onCreate: () => void }) => {
    const { publicKey } = useWallet();
    const { setVisible } = useWalletModal();
    const { vaults, loadingVaults, refresh } = useDeadBolt();
    const [filter, setFilter] = useState<Filter>('all');

    const filtered = useMemo(() => {
        const list = filter === 'all' ? vaults : vaults.filter((v) => v.roles.includes(filter));
        // Active first, then most urgent deadline first.
        return [...list].sort((a, b) => {
            if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
            return a.lastCheckIn + a.timeoutSeconds - (b.lastCheckIn + b.timeoutSeconds);
        });
    }, [vaults, filter]);

    if (!publicKey) {
        return (
            <div className="panel flex flex-col items-center px-6 py-16 text-center">
                <h3 className="font-display text-2xl font-semibold tracking-tight">Connect to see your vaults</h3>
                <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                    We'll find every vault where your wallet is the owner, backup beneficiary or safe panic wallet.
                </p>
                <button
                    onClick={() => setVisible(true)}
                    className="mt-6 h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:brightness-110"
                >
                    Connect Wallet
                </button>
            </div>
        );
    }

    const counts = (f: Filter) => (f === 'all' ? vaults.length : vaults.filter((v) => v.roles.includes(f)).length);

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-surface p-1">
                    {FILTERS.map((f) => (
                        <button
                            key={f.key}
                            onClick={() => setFilter(f.key)}
                            className={cn(
                                'rounded-md px-3 py-1.5 text-sm transition-colors',
                                filter === f.key ? 'bg-surface-raised text-foreground shadow-card' : 'text-muted-foreground hover:text-foreground',
                            )}
                        >
                            {f.label}
                            <span className="ml-1.5 font-mono text-xs text-muted-foreground">{counts(f.key)}</span>
                        </button>
                    ))}
                </div>
                <div className="flex items-center gap-2">
                    <FaucetButton />
                    <button
                        onClick={() => refresh()}
                        disabled={loadingVaults}
                        className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm text-muted-foreground hover:text-foreground disabled:opacity-50"
                    >
                        <RefreshCw className={cn('h-3.5 w-3.5', loadingVaults && 'animate-spin')} /> Refresh
                    </button>
                </div>
            </div>

            {loadingVaults && vaults.length === 0 ? (
                <div className="panel flex items-center justify-center gap-3 py-16 text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin" /> Scanning the chain for your vaults…
                </div>
            ) : filtered.length === 0 ? (
                <div className="panel flex flex-col items-center px-6 py-16 text-center">
                    <ShieldOff className="h-8 w-8 text-muted-foreground" />
                    <h3 className="mt-4 font-display text-xl font-semibold tracking-tight">No vaults here yet</h3>
                    <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                        {filter === 'all'
                            ? 'Your wallet isn’t linked to any DeadBolt vault.'
                            : 'No vaults match this role for your wallet.'}
                    </p>
                    <button
                        onClick={onCreate}
                        className="mt-6 h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:brightness-110"
                    >
                        Create a vault
                    </button>
                </div>
            ) : (
                <div className="space-y-5">
                    {filtered.map((v) => (
                        <VaultCard key={v.address} vault={v} />
                    ))}
                    <p className="text-center text-[11px] text-muted-foreground">
                        Fiat valuations are calculated privately in your browser for your connected wallet only.
                    </p>
                    <CoinGeckoAttribution className="-mt-3 text-center" />
                </div>
            )}
        </div>
    );
};

export default VaultDashboard;
