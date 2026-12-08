import { CheckCircle2, ExternalLink, Loader2, Radar } from 'lucide-react';
import { useDeadBolt } from '@/hooks/useDeadBolt';
import { explorerAddress, explorerTx, shortAddress } from '@/lib/constants';
import type { PingResult } from '@/lib/vaultLifecycle';
import { cn } from '@/lib/utils';

interface Destination {
    label: string;
    address: string;
}

interface Props {
    destinations: Destination[];
    /** Addresses must be valid before a ping can be sent. */
    ready: boolean;
    result: PingResult | null;
    onResult: (r: PingResult) => void;
    /** Shown in red when the user tries to create without verifying. */
    error?: string;
}

/**
 * Mandatory pre-lock step: one transaction sends 0.0001 SOL to each destination so the user can
 * confirm (in their own wallets) that the safe & backup addresses are live and controlled by them.
 */
const DestinationPingCheck = ({ destinations, ready, result, onResult, error }: Props) => {
    const { pingDestinations, pending } = useDeadBolt();
    const busy = pending === 'ping';
    const labelFor = (addr: string) =>
        destinations
            .filter((d) => d.address === addr)
            .map((d) => d.label)
            .join(' + ');

    const send = async () => {
        const res = await pingDestinations(destinations.map((d) => d.address));
        if (res) onResult(res);
    };

    return (
        <section
            aria-labelledby="ping-title"
            className={cn(
                'space-y-3 rounded-lg border p-4',
                result ? 'border-safe/40 bg-safe/[0.05]' : error ? 'border-danger/50 bg-danger/[0.04]' : 'border-border bg-surface-sunken/60',
            )}
        >
            <div className="flex items-start gap-3">
                {result ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-safe" /> : <Radar className="mt-0.5 h-4 w-4 shrink-0 text-primary" />}
                <div className="min-w-0 space-y-1">
                    <h3 id="ping-title" className="text-sm font-semibold">
                        Step 1 · Verify Safe & Backup Wallets <span className="font-normal text-muted-foreground">(0.0001 SOL Test Ping)</span>
                    </h3>
                    <p className="text-xs text-muted-foreground">
                        Before locking real funds, send a tiny test transfer to each destination and check it arrives in a wallet you control.
                        Brand-new, never-used addresses receive Solana's ~0.00089 SOL account minimum instead.
                    </p>
                </div>
            </div>

            {result ? (
                <div className="space-y-2 text-xs">
                    <ul className="space-y-1.5">
                        {result.sent.map((s) => (
                            <li key={s.address} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface px-3 py-2">
                                <span>
                                    <span className="font-medium">{labelFor(s.address)}</span>{' '}
                                    <a
                                        href={explorerAddress(s.address)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 font-mono text-primary hover:underline"
                                    >
                                        {shortAddress(s.address)} <ExternalLink className="h-3 w-3" />
                                    </a>
                                </span>
                                <span className="font-mono text-muted-foreground">+{(s.lamports / 1e9).toFixed(s.lamports >= 1_000_000 ? 5 : 4)} SOL</span>
                            </li>
                        ))}
                    </ul>
                    <a
                        href={explorerTx(result.signature)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                    >
                        View test ping transaction on Solscan <ExternalLink className="h-3 w-3" />
                    </a>
                    <p className="text-muted-foreground">Open each wallet and confirm the deposit shows up. Change an address and you'll need to ping again.</p>
                </div>
            ) : (
                <>
                    <button
                        type="button"
                        onClick={send}
                        disabled={!ready || busy}
                        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-primary/50 bg-primary/10 px-4 text-sm font-semibold text-primary transition hover:bg-primary/15 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                    >
                        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                        Send Test Ping
                    </button>
                    {error && <p className="text-xs text-danger">{error}</p>}
                </>
            )}
        </section>
    );
};

export default DestinationPingCheck;
