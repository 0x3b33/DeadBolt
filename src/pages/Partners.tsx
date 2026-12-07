import { useEffect, useMemo, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js';
import { Check, Copy, Loader2, RefreshCw } from 'lucide-react';
import Layout from '@/components/Layout';
import { Input } from '@/components/ui/input';
import { useDeadBolt } from '@/hooks/useDeadBolt';
import { usePartnerStats } from '@/hooks/usePartnerStats';
import { useToast } from '@/hooks/use-toast';
import { DEFAULT_ANNUAL_FEE_SOL, shortAddress } from '@/lib/constants';
import { cn } from '@/lib/utils';

const toValid = (v: string): string | null => {
    try {
        const k = new PublicKey(v.trim());
        return k.equals(PublicKey.default) ? null : k.toBase58();
    } catch {
        return null;
    }
};

const Partners = () => {
    const { publicKey } = useWallet();
    const { config } = useDeadBolt();
    const { toast } = useToast();

    const [input, setInput] = useState('');
    const [edited, setEdited] = useState(false);
    const [copied, setCopied] = useState(false);

    // Auto-fill with the connected wallet unless the user typed their own address.
    useEffect(() => {
        if (!edited) setInput(publicKey?.toBase58() ?? '');
    }, [publicKey, edited]);

    const address = useMemo(() => toValid(input), [input]);
    const link = address ? `${window.location.origin}/?ref=${address}` : '';
    const { stats, loading, error, reload } = usePartnerStats(address);

    const feeSol = config ? config.annualFeeLamports / LAMPORTS_PER_SOL : DEFAULT_ANNUAL_FEE_SOL;
    // Custom PartnerTier rate if this address has one, else the live global default (15% fallback).
    const pct = stats ? stats.commissionBps / 100 : config ? config.partnerBps / 100 : 15;
    const perVault = (feeSol * pct) / 100;

    const copy = async () => {
        if (!link) return;
        await navigator.clipboard.writeText(link);
        setCopied(true);
        toast({ title: 'Referral link copied' });
        setTimeout(() => setCopied(false), 1800);
    };

    const steps = [
        { title: `Earn ${pct}% of every fee`, body: `${pct}% of the ${feeSol} SOL annual fee (${perVault.toFixed(4)} SOL) whenever someone creates a vault through your link.${stats?.customTier ? ' This is your custom partner tier.' : ''} Commission comes from the annual fee only, never from rescue fees.` },
        { title: 'Renewals pay you too', body: 'Your address is written into the vault for good, so every yearly auto-renewal pays you again for as long as it runs.' },
        { title: 'Paid in real time, on-chain', body: 'The program sends your share straight to your wallet in the same transaction. There are no payouts to wait for and no claim step.' },
    ];

    const statTiles = [
        { label: 'Referred vaults', value: stats ? String(stats.referredVaults) : '—' },
        { label: 'Still active', value: stats ? String(stats.activeVaults) : '—' },
        {
            label: 'Total SOL earned',
            value: stats ? (stats.estimatedEarnedLamports / LAMPORTS_PER_SOL).toFixed(4) : '—',
            accent: true,
        },
    ];

    return (
        <Layout>
            <section className="container py-12 md:py-16">
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">Partner portal</p>
                <h1 className="mt-2 max-w-2xl font-display text-4xl font-semibold leading-[1.08] tracking-[-0.02em] sm:text-5xl">
                    Share DeadBolt. <span className="text-primary">Get paid on-chain.</span>
                </h1>

                <div className="mt-10 grid gap-5 lg:grid-cols-[1fr_1.25fr]">
                    {/* How it works */}
                    <ol className="panel space-y-5 p-5 sm:p-7">
                        <h2 className="font-display text-lg font-semibold tracking-tight">How it works</h2>
                        {steps.map((s, i) => (
                            <li key={s.title} className="flex gap-4">
                                <span className="font-mono text-xs text-muted-foreground/70">0{i + 1}</span>
                                <div>
                                    <h3 className="font-display text-[16px] font-semibold tracking-tight">{s.title}</h3>
                                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
                                </div>
                            </li>
                        ))}
                    </ol>

                    <div className="flex flex-col gap-5">
                        {/* Link generator */}
                        <div className="panel p-5 sm:p-7">
                            <h2 className="font-display text-lg font-semibold tracking-tight">Your referral link</h2>
                            <p className="mt-1 text-sm text-muted-foreground">
                                {publicKey ? 'Filled in with your connected wallet. ' : ''}Paste any Solana address to receive payouts there instead.
                            </p>
                            <Input
                                value={input}
                                onChange={(e) => {
                                    setEdited(true);
                                    setInput(e.target.value);
                                }}
                                placeholder="Payout wallet address"
                                className="mt-4 h-11 bg-surface-sunken font-mono text-sm"
                            />
                            {input && !address && <p className="mt-2 text-xs text-danger">Enter a valid Solana address</p>}

                            <div className="mt-4 flex items-stretch gap-2">
                                <div
                                    className={cn(
                                        'flex min-w-0 flex-1 items-center rounded-lg border border-border bg-surface-sunken px-3 font-mono text-[13px]',
                                        !link && 'text-muted-foreground',
                                    )}
                                >
                                    <span className="truncate">{link || `${window.location.origin}/?ref=…`}</span>
                                </div>
                                <button
                                    onClick={copy}
                                    disabled={!link}
                                    className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50"
                                >
                                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                                    {copied ? 'Copied' : 'Copy'}
                                </button>
                            </div>
                        </div>

                        {/* Stats */}
                        <div className="panel p-5 sm:p-7">
                            <div className="flex items-center justify-between gap-3">
                                <h2 className="font-display text-lg font-semibold tracking-tight">
                                    On-chain stats
                                    {address && <span className="ml-2 font-mono text-xs font-normal text-muted-foreground">{shortAddress(address, 5)}</span>}
                                </h2>
                                <button
                                    onClick={reload}
                                    disabled={!address || loading}
                                    aria-label="Refresh stats"
                                    className="text-muted-foreground hover:text-foreground disabled:opacity-40"
                                >
                                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                                </button>
                            </div>
                            {error ? (
                                <p className="mt-4 text-sm text-danger">{error}</p>
                            ) : (
                                <dl className="mt-5 grid grid-cols-3 gap-3">
                                    {statTiles.map((t) => (
                                        <div key={t.label} className="rounded-lg border border-border bg-surface-sunken p-3 sm:p-4">
                                            <dt className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">{t.label}</dt>
                                            <dd className={cn('mt-1.5 font-mono text-xl font-semibold tabular-nums sm:text-2xl', t.accent && 'text-primary')}>
                                                {t.value}
                                            </dd>
                                        </div>
                                    ))}
                                </dl>
                            )}
                            <p className="mt-3 text-xs text-muted-foreground">
                                {address
                                    ? `Earnings = paid vault-years × current fee × ${pct}%. If the fee has changed, this is an estimate.`
                                    : 'Connect a wallet or enter an address to see stats.'}
                            </p>
                        </div>
                    </div>
                </div>
            </section>
        </Layout>
    );
};

export default Partners;
