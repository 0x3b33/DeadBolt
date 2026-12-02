import type { ReactNode } from 'react';
import Header from './Header';
import Footer from './Footer';
import { useReferral } from '@/hooks/useReferral';

/** Shared page shell. Also captures `?ref=` on any route so referrals are never lost. */
const Layout = ({ children }: { children: ReactNode }) => {
    useReferral();
    return (
        <div className="grain relative flex min-h-screen flex-col">
            <Header />
            <main className="relative z-10 flex-1">{children}</main>
            <Footer />
        </div>
    );
};

export default Layout;
