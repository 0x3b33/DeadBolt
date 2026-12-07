import { Lock } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Private executive summary for VC calls. Rendered only inside the wallet-gated AdminDashboard and
 * lazy-loaded, so this copy ships in its own chunk that public visitors never download.
 */

const WEDGE = [
    {
        title: 'Zero Pooled Risk',
        body: 'Every vault is its own isolated Solana PDA. No shared pool, no admin withdrawal, nothing for one exploit to drain at scale.',
    },
    {
        title: '1-Click Atomic Kill Switch',
        body: 'SOL and every SPL token sweep to the cold Safe wallet in one signature, confirmed in about a second. All or nothing.',
    },
    {
        title: '90-Day Auto-Recovery',
        body: 'Miss your check-ins and the Backup wallet can claim the vault. Self-custody inheritance with no lawyers or custodians.',
    },
];

interface Rung {
    version: string;
    product: string;
    price: string;
    status: 'Devnet' | 'Planned';
    detail: string;
    points?: string[];
    highlight?: boolean;
}

const LADDER: Rung[] = [
    {
        version: 'V1',
        product: 'Core',
        price: '0.15 SOL/yr',
        status: 'Devnet',
        detail: 'Isolated PDA vault, atomic Kill Switch, 90-day recovery, CoinGecko valuation & tax receipts. Rate locked for life for Founding Vaults.',
    },
    {
        version: 'V2',
        product: 'Yield & Multi-Asset',
        price: '0.25 SOL/yr',
        status: 'Planned',
        detail: 'JitoSOL / mSOL staking (~6.5% APY) plus cbBTC and wETH. Pays for itself at ~3.85+ staked SOL.',
    },
    {
        version: 'V2',
        product: 'Fortress',
        price: '0.50 SOL/yr',
        status: 'Planned',
        detail: '5-shard canary tripwire: touching any shard auto-sweeps the rest. 1-hour withdrawal cooldown.',
    },
    {
        version: 'V3',
        product: 'Whale',
        price: '1.50 SOL/yr',
        status: 'Planned',
        detail: '10–25 shards with custom cooldowns. Add-ons: Keeper Auto-Delivery (+0.05 SOL/yr) and Stealth Duress decoy (+0.25 SOL/yr).',
    },
    {
        version: 'V4',
        product: 'Self-Custody Spending Card',
        price: '0.5%–1.5% interchange',
        status: 'Planned',
        detail: 'Visa/Mastercard, Apple Pay and Google Pay spending from a Monthly Spending Allowance sub-vault, via a licensed UK/EU issuer (Rain, Baanx, Gnosis Pay, Holyheld).',
        points: [
            'No fiat held, no banking licence: the issuer runs KYC and settlement.',
            'Panic Card Freeze: the Kill Switch freezes the card and sweeps unspent allowance to cold storage.',
            'Interchange share on everyday spend while the vault keeps earning JitoSOL yield.',
        ],
        highlight: true,
    },
];

const MOAT = [
    { title: '@deadbolt/sdk', body: 'Permissionless SDK so any wallet or app can create and protect vaults without asking us.' },
    { title: 'Solana Blinks', body: 'Check in or fire the Kill Switch straight from Phantom feeds and X posts.' },
    {
        title: '15% on-chain rev-share',
        body: 'Paid automatically to consumer wallets and estate planners on every referred vault fee. Custom on-chain tiers for strategic VIP partners.',
    },
];

const SectionTitle = ({ children }: { children: React.ReactNode }) => (
    <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{children}</h3>
);

const InvestorVisionTab = () => (
    <article className="panel relative overflow-hidden">
        <div className="hairline-grid pointer-events-none absolute inset-0 opacity-40" aria-hidden />

        <div className="relative space-y-10 px-5 py-8 sm:px-8 sm:py-10">
            <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">Investor & VC Vision</p>
                    <h2 className="mt-2 max-w-2xl font-display text-3xl font-semibold leading-[1.1] tracking-[-0.02em] sm:text-4xl">
                        The self-custody safety layer for Solana, from vault to card.
                    </h2>
                </div>
                <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-border-strong px-3 py-1 text-[11px] text-muted-foreground">
                    <Lock className="h-3 w-3" /> Admin only · not public
                </span>
            </header>

            <section className="space-y-4">
                <SectionTitle>01 · The core wedge</SectionTitle>
                <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-3">
                    {WEDGE.map((w) => (
                        <div key={w.title} className="bg-surface-raised p-5">
                            <p className="font-display text-lg font-semibold tracking-tight">{w.title}</p>
                            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{w.body}</p>
                        </div>
                    ))}
                </div>
            </section>

            <section className="space-y-4">
                <SectionTitle>02 · V1 → V4 product & pricing ladder</SectionTitle>
                <ol className="overflow-hidden rounded-xl border border-border">
                    {LADDER.map((r) => (
                        <li
                            key={`${r.version}-${r.product}`}
                            className={cn(
                                'grid gap-3 border-b border-border px-5 py-4 last:border-b-0 sm:grid-cols-[4rem_1fr_auto] sm:gap-5',
                                r.highlight ? 'bg-primary/[0.06]' : 'bg-surface-raised',
                            )}
                        >
                            <span className={cn('font-mono text-sm font-semibold', r.highlight ? 'text-primary' : 'text-muted-foreground')}>{r.version}</span>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <p className="font-semibold">{r.product}</p>
                                    <span
                                        className={cn(
                                            'rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em]',
                                            r.status === 'Devnet' ? 'bg-safe/15 text-safe' : 'bg-muted text-muted-foreground',
                                        )}
                                    >
                                        {r.status}
                                    </span>
                                </div>
                                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{r.detail}</p>
                                {r.points && (
                                    <ul className="mt-3 space-y-1.5 text-sm">
                                        {r.points.map((p) => (
                                            <li key={p} className="flex gap-2">
                                                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" aria-hidden />
                                                <span>{p}</span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                            <span className={cn('font-mono text-sm tabular-nums sm:text-right', r.highlight && 'text-primary')}>{r.price}</span>
                        </li>
                    ))}
                </ol>
                <p className="text-xs text-muted-foreground">
                    Universal: 0.5% payout fee on Kill Switch and recovery claims only. V1 vaults keep their locked rate when later tiers launch.
                </p>
            </section>

            <section className="space-y-4">
                <SectionTitle>03 · Distribution moat</SectionTitle>
                <div className="grid gap-4 md:grid-cols-3">
                    {MOAT.map((m) => (
                        <div key={m.title} className="rounded-xl border border-border bg-surface-sunken p-5">
                            <p className="font-mono text-sm font-semibold text-primary">{m.title}</p>
                            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{m.body}</p>
                        </div>
                    ))}
                </div>
            </section>
        </div>
    </article>
);

export default InvestorVisionTab;
