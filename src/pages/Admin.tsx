import type { ReactNode } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import { Loader2, Lock } from 'lucide-react';
import Layout from '@/components/Layout';
import AdminDashboard from '@/components/admin/AdminDashboard';
import { useDeadBolt } from '@/hooks/useDeadBolt';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { shortAddress } from '@/lib/constants';

const Notice = ({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) => (
    <div className="panel mx-auto flex max-w-xl flex-col items-center px-6 py-14 text-center">
        <Lock className="h-7 w-7 text-muted-foreground" />
        <h2 className="mt-4 font-display text-2xl font-semibold tracking-tight">{title}</h2>
        <div className="mt-2 max-w-sm text-sm text-muted-foreground">{children}</div>
        {action && <div className="mt-6">{action}</div>}
    </div>
);

const Admin = () => {
    const { publicKey, disconnect } = useWallet();
    const { setVisible } = useWalletModal();
    const { config, configStatus, refreshConfig } = useDeadBolt();
    const { isAdmin } = useAdminAccess();

    let body: ReactNode;
    if (!publicKey) {
        body = (
            <Notice
                title="Admin login"
                action={
                    <button onClick={() => setVisible(true)} className="h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:brightness-110">
                        Connect Wallet
                    </button>
                }
            >
                Connect the admin wallet to manage protocol settings.
            </Notice>
        );
    } else if (configStatus === 'loading') {
        body = (
            <div className="panel flex items-center justify-center gap-3 py-16 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" /> Loading on-chain config…
            </div>
        );
    } else if (configStatus !== 'ready' || !config) {
        body = (
            <Notice
                title="Couldn't load config"
                action={
                    <button onClick={refreshConfig} className="h-10 rounded-lg border border-border-strong px-5 text-sm hover:bg-accent">
                        Retry
                    </button>
                }
            >
                The on-chain config couldn't be read. Check your connection and try again.
            </Notice>
        );
    } else if (!isAdmin) {
        body = (
            <Notice
                title="Access denied"
                action={
                    <button onClick={() => disconnect()} className="h-10 rounded-lg border border-border-strong px-5 text-sm hover:bg-accent">
                        Switch wallet
                    </button>
                }
            >
                The connected wallet (<span className="font-mono text-foreground">{shortAddress(publicKey.toBase58())}</span>) is not authorized to
                access this page.
            </Notice>
        );
    } else {
        body = <AdminDashboard config={config} />;
    }

    return (
        <Layout>
            <section className="container py-12 md:py-16">
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">Protocol</p>
                <h1 className="mt-2 font-display text-4xl font-semibold tracking-[-0.02em]">Admin</h1>
                <p className="mb-8 mt-2 max-w-xl text-sm text-muted-foreground">
                    Analytics, partner tiers and fee controls, read straight from Solana. The contract has no admin withdrawal, so nothing here can move funds
                    out of vaults.
                </p>
                {body}
            </section>
        </Layout>
    );
};

export default Admin;
