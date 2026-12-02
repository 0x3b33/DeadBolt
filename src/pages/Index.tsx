import { useState } from 'react';
import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import Layout from '@/components/Layout';
import Hero from '@/components/Hero';
import CreateVaultForm from '@/components/CreateVaultForm';
import VaultDashboard from '@/components/VaultDashboard';
import Faq from '@/components/Faq';
import { useDeadBolt } from '@/hooks/useDeadBolt';
import { cn } from '@/lib/utils';

type Tab = 'create' | 'vaults';

const Index = () => {
    const [tab, setTab] = useState<Tab>('create');
    const { config, vaults } = useDeadBolt();
    const feeSol = config ? config.annualFeeLamports / LAMPORTS_PER_SOL : undefined;

    const tabs: { key: Tab; label: string; badge?: number }[] = [
        { key: 'create', label: 'Create Vault' },
        { key: 'vaults', label: 'My Vaults & Panic Dashboard', badge: vaults.length || undefined },
    ];

    return (
        <Layout>
            <Hero annualFeeSol={feeSol} />
            <Faq />

            <section className="container pb-24">
                <div className="mb-6 flex gap-6 overflow-x-auto border-b border-border">
                    {tabs.map((t) => (
                        <button
                            key={t.key}
                            onClick={() => setTab(t.key)}
                            className={cn(
                                'relative -mb-px flex shrink-0 items-center gap-2 border-b-2 pb-3 pt-1 font-display text-[15px] font-medium tracking-tight transition-colors',
                                tab === t.key
                                    ? 'border-primary text-foreground'
                                    : 'border-transparent text-muted-foreground hover:text-foreground',
                            )}
                        >
                            {t.label}
                            {t.badge !== undefined && (
                                <span className="rounded-full bg-primary/15 px-1.5 font-mono text-[11px] text-primary">{t.badge}</span>
                            )}
                        </button>
                    ))}
                </div>

                {tab === 'create' ? (
                    <CreateVaultForm onCreated={() => setTab('vaults')} />
                ) : (
                    <VaultDashboard onCreate={() => setTab('create')} />
                )}
            </section>
        </Layout>
    );
};

export default Index;
