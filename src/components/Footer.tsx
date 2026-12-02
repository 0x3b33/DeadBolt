import { Link } from 'react-router-dom';
import { Lock, ShieldAlert } from 'lucide-react';
import { DEVNET_FAUCET_URL, DEVNET_USDC_FAUCET_URL, IS_TEST_CLUSTER, SUPPORT_LINKS } from '@/lib/constants';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import VerifyStrip from '@/components/VerifyStrip';

const Footer = () => {
    const { showAdminLink } = useAdminAccess();

    return (
    <footer className="relative z-10 border-t border-border">
        <div className="container grid gap-8 py-10 text-sm sm:grid-cols-[1.5fr_1fr_1fr]">
            <div className="space-y-2">
                <p className="font-display text-base font-semibold tracking-tight">
                    Dead<span className="text-primary">Bolt</span>
                </p>
                <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
                    Non-custodial. Your funds only ever move by program rules you set.
                </p>
                <p className="flex max-w-sm items-start gap-2 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs leading-relaxed text-foreground/90">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger" />
                    <span>
                        <strong className="font-semibold">Security Notice:</strong> DeadBolt admins will NEVER DM you first or ask for
                        your seed phrase.
                    </span>
                </p>
            </div>

            <div>
                <p className="mb-3 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Support / Community</p>
                <ul className="space-y-1.5">
                    {SUPPORT_LINKS.map((l) => (
                        <li key={l.label}>
                            <a
                                href={l.href}
                                target="_blank"
                                rel="noreferrer"
                                className="text-foreground/80 transition-colors hover:text-primary"
                            >
                                {l.label}
                            </a>
                        </li>
                    ))}
                </ul>
            </div>

            <div>
                <p className="mb-3 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Protocol</p>
                <ul className="space-y-1.5">
                    <li>
                        <Link to="/" className="text-foreground/80 hover:text-primary">
                            Vaults
                        </Link>
                    </li>
                    <li>
                        <Link to="/partners" className="text-foreground/80 hover:text-primary">
                            Partners
                        </Link>
                    </li>
                    <li>
                        <Link to="/roadmap" className="text-foreground/80 hover:text-primary">
                            Roadmap
                        </Link>
                    </li>
                    {IS_TEST_CLUSTER && (
                        <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <a
                                href={DEVNET_FAUCET_URL}
                                target="_blank"
                                rel="noreferrer"
                                className="text-foreground/80 transition-colors hover:text-primary"
                            >
                                Devnet SOL faucet
                            </a>
                            <span className="text-muted-foreground" aria-hidden>
                                ·
                            </span>
                            <TooltipProvider delayDuration={150}>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <a
                                            href={DEVNET_USDC_FAUCET_URL}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="text-foreground/80 transition-colors hover:text-primary"
                                        >
                                            Circle Devnet USDC Faucet
                                        </a>
                                    </TooltipTrigger>
                                    <TooltipContent>Select Solana Devnet + USDC</TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        </li>
                    )}
                </ul>
            </div>
        </div>

        <div className="border-t border-border/70">
            <div className="container flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Verify on-chain</p>
                <VerifyStrip />
            </div>
        </div>

        <div className="border-t border-border/70">
            <div className="container flex items-center justify-between gap-4 py-4 text-xs text-muted-foreground">
                <span>© {new Date().getFullYear()} DeadBolt</span>
                {showAdminLink && (
                    <Link to="/admin" className="inline-flex items-center gap-1.5 transition-colors hover:text-primary">
                        <Lock className="h-3 w-3" />
                        Admin
                    </Link>
                )}
            </div>
        </div>
    </footer>
    );
};

export default Footer;
