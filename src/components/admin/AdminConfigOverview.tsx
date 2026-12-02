import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import { ExternalLink } from 'lucide-react';
import { explorerAddress, shortAddress } from '@/lib/constants';
import { configAddress, programId } from '@/lib/configAddress';
import type { ConfigView } from '@/lib/vaultTypes';

const AddressValue = ({ addr }: { addr: string }) => (
    <a href={explorerAddress(addr)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-mono text-sm hover:text-primary">
        {shortAddress(addr, 6)}
        <ExternalLink className="h-3 w-3" />
    </a>
);

const AdminConfigOverview = ({ config }: { config: ConfigView }) => {
    const rows: [string, React.ReactNode, string?][] = [
        ['Admin', <AddressValue addr={config.admin} />],
        ['Platform treasury', <AddressValue addr={config.platformTreasury} />, `Receives annual-fee share + ${config.rescueFeeBps / 100}% rescue fees`],
        [
            'Annual fee',
            <span className="font-mono text-sm">{(config.annualFeeLamports / LAMPORTS_PER_SOL).toString()} SOL</span>,
            `${config.annualFeeLamports.toLocaleString()} lamports`,
        ],
        ['Default partner %', <span className="font-mono text-sm">{config.partnerBps / 100}%</span>, `${config.partnerBps} bps · annual fees only`],
        ['Rescue fee', <span className="font-mono text-sm">{config.rescueFeeBps / 100}%</span>, `${config.rescueFeeBps} bps · hard cap 5% on-chain`],
        ['Config account', <AddressValue addr={configAddress} />],
        ['Program', <AddressValue addr={programId} />],
    ];

    return (
        <section className="panel p-5 sm:p-7">
            <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-safe" />
                <h2 className="font-display text-xl font-semibold tracking-tight">Live on-chain config</h2>
            </div>
            <dl className="mt-5 divide-y divide-border">
                {rows.map(([label, value, hint]) => (
                    <div key={label} className="flex items-start justify-between gap-4 py-3">
                        <dt className="text-sm text-muted-foreground">{label}</dt>
                        <dd className="text-right">
                            {value}
                            {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
};

export default AdminConfigOverview;
