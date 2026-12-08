import { ExternalLink, Lock, LockOpen } from 'lucide-react';
import { useUpgradeAuthority } from '@/hooks/useUpgradeAuthority';
import { IS_MAINNET, explorerAddress, explorerTx, shortAddress } from '@/lib/constants';
import { programId } from '@/lib/configAddress';
import { cn } from '@/lib/utils';

/** Revocation transaction (`solana program set-upgrade-authority --final`). Set VITE_PROGRAM_FREEZE_TX after the Mainnet freeze. */
const FREEZE_TX = (import.meta.env.VITE_PROGRAM_FREEZE_TX as string | undefined)?.trim() || '';

/**
 * Trust-section proof card: the program's upgrade authority, read live from the chain.
 * Shows `Upgrade Authority: None` once V1 is frozen on Mainnet, plus the revocation tx link.
 */
const ProgramImmutabilityBadge = ({ className }: { className?: string }) => {
    const state = useUpgradeAuthority();
    const frozen = state.status === 'ready' && state.authority === null;

    return (
        <div
            className={cn(
                'rounded-xl border p-4',
                frozen ? 'border-safe/40 bg-safe/[0.06]' : 'border-border bg-surface-sunken/70',
                className,
            )}
        >
            <div className="flex items-center justify-between gap-3">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Program Immutability</p>
                <span
                    className={cn(
                        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                        frozen ? 'border-safe/50 bg-safe/10 text-safe' : 'border-warning/50 bg-warning/10 text-warning',
                    )}
                >
                    {frozen ? <Lock className="h-3 w-3" /> : <LockOpen className="h-3 w-3" />}
                    {state.status === 'loading' ? 'Checking…' : frozen ? 'Frozen' : IS_MAINNET ? 'Freeze pending' : 'Devnet · upgradeable'}
                </span>
            </div>

            <p className="mt-2 font-mono text-sm text-foreground">
                Upgrade Authority:{' '}
                {state.status === 'ready' ? (
                    state.authority === null ? (
                        <span className="font-semibold text-safe">None</span>
                    ) : (
                        <a href={explorerAddress(state.authority)} target="_blank" rel="noreferrer" className="hover:text-primary">
                            {shortAddress(state.authority, 5)}
                        </a>
                    )
                ) : state.status === 'error' ? (
                    <span className="text-muted-foreground">unavailable</span>
                ) : (
                    <span className="text-muted-foreground">…</span>
                )}
            </p>

            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {frozen
                    ? 'V1 can never be changed by anyone, including us. Read live from the chain.'
                    : 'V1 Mainnet will be frozen after its security reviews, so no one (including us) can change the code. Read live from the chain.'}
            </p>

            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                <a href={explorerAddress(programId)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                    Program on Solscan <ExternalLink className="h-3 w-3" />
                </a>
                {FREEZE_TX && (
                    <a href={explorerTx(FREEZE_TX)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                        Revocation transaction <ExternalLink className="h-3 w-3" />
                    </a>
                )}
            </div>
        </div>
    );
};

export default ProgramImmutabilityBadge;
