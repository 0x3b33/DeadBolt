import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useWallet } from '@solana/wallet-adapter-react';
import { trackPageview, trackWalletConnect } from '@/lib/analytics';

/** Invisible: records anonymous pageviews and whether a wallet connected (never the address). */
const SiteTracker = () => {
    const { pathname } = useLocation();
    const { connected } = useWallet();

    useEffect(() => {
        // Admin views would skew the numbers.
        if (pathname.startsWith('/admin')) return;
        trackPageview(pathname);
    }, [pathname]);

    useEffect(() => {
        if (connected) trackWalletConnect();
    }, [connected]);

    return null;
};

export default SiteTracker;
