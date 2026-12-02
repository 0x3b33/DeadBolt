import { useState } from 'react';
import { Check, Copy, ExternalLink, Github } from 'lucide-react';
import { GITHUB_REPO_URL, IS_MAINNET, explorerAddress } from '@/lib/constants';
import { programId } from '@/lib/configAddress';
import { cn } from '@/lib/utils';

/** Footer trust strip: network badge, live Program ID (Solscan) and source code link. */
const VerifyStrip = () => {
    const [copied, setCopied] = useState(false);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(programId);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch {
            /* clipboard unavailable — the Solscan link still works */
        }
    };

    return (
        <div className="flex flex-wrap items-center gap-2">
            <span
                className={cn(
                    'inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em]',
                    IS_MAINNET ? 'border-safe/40 bg-safe/10 text-safe' : 'border-warning/40 bg-warning/10 text-warning',
                )}
                title={IS_MAINNET ? 'Connected to Solana Mainnet-Beta' : 'Test network — funds have no real value'}
            >
                <span className="relative flex h-1.5 w-1.5">
                    <span className={cn('absolute inline-flex h-full w-full animate-ping rounded-full opacity-60', IS_MAINNET ? 'bg-safe' : 'bg-warning')} />
                    <span className={cn('relative inline-flex h-1.5 w-1.5 rounded-full', IS_MAINNET ? 'bg-safe' : 'bg-warning')} />
                </span>
                {IS_MAINNET ? 'Mainnet live' : 'Devnet'}
            </span>

            <span className="inline-flex h-7 items-center overflow-hidden rounded-md border border-border bg-surface-sunken text-[11px]">
                <span className="px-2 text-muted-foreground">Program</span>
                <a
                    href={explorerAddress(programId)}
                    target="_blank"
                    rel="noreferrer"
                    title={`${programId} — view on Solscan`}
                    className="inline-flex h-full items-center gap-1 border-l border-border px-2 font-mono text-foreground/85 transition-colors hover:text-primary"
                >
                    {`${programId.slice(0, 7)}…${programId.slice(-5)}`}
                    <ExternalLink className="h-3 w-3" />
                </a>
                <button
                    type="button"
                    onClick={copy}
                    aria-label="Copy program ID"
                    className="inline-flex h-full items-center border-l border-border px-2 text-muted-foreground transition-colors hover:text-primary"
                >
                    {copied ? <Check className="h-3 w-3 text-safe" /> : <Copy className="h-3 w-3" />}
                </button>
            </span>

            <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border px-2.5 text-[11px] text-foreground/85 transition-colors hover:border-primary/50 hover:text-primary"
            >
                <Github className="h-3.5 w-3.5" />
                Verified source on GitHub
            </a>
        </div>
    );
};

export default VerifyStrip;
