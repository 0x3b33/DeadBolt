import { useCallback, useEffect, useState } from 'react';
import { utils } from '@coral-xyz/anchor';
import { useWallet } from '@solana/wallet-adapter-react';
import { adminProofMessage, fetchSiteAnalytics, type AdminProof, type SiteAnalytics } from '@/lib/analytics';

const PROOF_KEY = 'deadbolt:admin-proof';
const PROOF_TTL_MS = 11 * 60 * 60 * 1000; // server accepts 12h

const loadProof = (wallet: string): AdminProof | null => {
    try {
        const p = JSON.parse(sessionStorage.getItem(PROOF_KEY) ?? 'null') as AdminProof | null;
        if (!p || p.wallet !== wallet) return null;
        const issued = Date.parse(p.message.split('\n')[2]?.slice(8) ?? '');
        return Date.now() - issued < PROOF_TTL_MS ? p : null;
    } catch {
        return null;
    }
};

/**
 * Admin-only site analytics. The admin signs a short message once per ~12h (free, no transaction);
 * the server verifies it against the on-chain config admin before returning data.
 */
export const useSiteAnalytics = (days: number) => {
    const { publicKey, signMessage } = useWallet();
    const wallet = publicKey?.toBase58() ?? null;

    const [data, setData] = useState<SiteAnalytics | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [needsSignature, setNeedsSignature] = useState(false);

    const load = useCallback(
        async (proof: AdminProof) => {
            setLoading(true);
            setError(null);
            try {
                setData(await fetchSiteAnalytics(proof, days));
                setNeedsSignature(false);
            } catch (e) {
                const status = (e as Error & { status?: number }).status;
                if (status === 401) {
                    sessionStorage.removeItem(PROOF_KEY);
                    setNeedsSignature(true);
                }
                setError((e as Error).message);
            } finally {
                setLoading(false);
            }
        },
        [days],
    );

    const unlock = useCallback(async () => {
        if (!wallet || !signMessage) {
            setError("This wallet can't sign messages.");
            return;
        }
        try {
            const message = adminProofMessage(wallet);
            const sig = await signMessage(new TextEncoder().encode(message));
            const proof = { wallet, message, signature: utils.bytes.bs58.encode(sig) };
            sessionStorage.setItem(PROOF_KEY, JSON.stringify(proof));
            await load(proof);
        } catch (e) {
            setError(/reject|declin|cancel/i.test((e as Error).message) ? 'Signature cancelled.' : (e as Error).message);
        }
    }, [wallet, signMessage, load]);

    const refresh = useCallback(() => {
        if (!wallet) return;
        const proof = loadProof(wallet);
        if (proof) load(proof);
        else setNeedsSignature(true);
    }, [wallet, load]);

    useEffect(() => {
        refresh();
    }, [refresh]);

    return { data, loading, error, needsSignature, unlock, refresh };
};
