import { ChevronRight, Sparkles } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import StakingEstimator from '@/components/StakingEstimator';
import { SUPPORT_LINKS } from '@/lib/constants';

/**
 * Secondary, collapsed entry point for the V2 staking simulation so the V1 fee card stays focused
 * on self-custody protection. Waitlist = the official Telegram channel.
 */
const V2YieldPreviewDialog = ({ depositSol, feeSol }: { depositSol: number; feeSol: number }) => {
    const waitlist = SUPPORT_LINKS.find((l) => l.label === 'Telegram')?.href ?? SUPPORT_LINKS[0]?.href;

    return (
        <Dialog>
            <DialogTrigger asChild>
                <button
                    type="button"
                    className="group flex w-full items-center justify-between gap-3 rounded-lg border border-dashed border-border-strong px-4 py-3 text-left text-sm transition-colors hover:border-primary/50 hover:bg-primary/[0.03]"
                >
                    <span className="flex items-center gap-2.5">
                        <Sparkles className="h-4 w-4 text-primary" />
                        <span>
                            <span className="font-medium">V2 Yield Preview</span>{' '}
                            <span className="text-muted-foreground">(Join Waitlist)</span>
                        </span>
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle className="font-display tracking-tight">V2 Yield Preview</DialogTitle>
                    <DialogDescription>
                        Staking and larger vaults arrive in V2, a separate contract. DeadBolt V1 never stakes your funds.
                    </DialogDescription>
                </DialogHeader>
                <StakingEstimator depositSol={depositSol} feeSol={feeSol} />
                {waitlist && (
                    <a
                        href={waitlist}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition hover:brightness-110"
                    >
                        Join the V2 waitlist
                    </a>
                )}
            </DialogContent>
        </Dialog>
    );
};

export default V2YieldPreviewDialog;
