import { useCallback, useEffect, useState } from 'react';
import { useConnection } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { useDeadBolt } from './useDeadBolt';
import { SECONDS_PER_DAY } from '@/lib/constants';
import { effectiveBps, fetchPartnerTiers } from '@/lib/partnerTiers';

const YEAR = 365 * SECONDS_PER_DAY;

export interface PartnerStats {
    referredVaults: number;
    activeVaults: number;
    /** Paid subscription-years across all referred vaults (Year 1 + renewals). */
    paidYears: number;
    /** paidYears × current annual fee × partner commission. */
    estimatedEarnedLamports: number;
    /** This partner's commission: custom PartnerTier if active, else config.partner_bps. */
    commissionBps: number;
    customTier: boolean;
}

/** Scans Vault accounts where partner_wallet == `address` and derives earnings. */
export const usePartnerStats = (address: string | null) => {
    const { readSdk, config } = useDeadBolt();
    const { connection } = useConnection();
    const [stats, setStats] = useState<PartnerStats | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!address) {
            setStats(null);
            return;
        }
        setLoading(true);
        setError(null);
        const [res, tiers] = await Promise.all([readSdk.getPartnerVaults(new PublicKey(address)), fetchPartnerTiers(connection).catch(() => [])]);
        if (!res.success) {
            setError(res.error ?? 'Failed to load partner stats');
            setLoading(false);
            return;
        }
        const vaults = res.data ?? [];
        let paidYears = 0;
        let active = 0;
        for (const { account } of vaults) {
            if (account.isActive) active++;
            const span = account.paidUntil.toNumber() - account.createdAt.toNumber();
            paidYears += Math.max(1, Math.floor((span + 30 * SECONDS_PER_DAY) / YEAR));
        }
        const fee = config?.annualFeeLamports ?? 0;
        const tier = effectiveBps(address, tiers, config?.partnerBps ?? 0);
        const bps = tier.bps;
        setStats({
            commissionBps: bps,
            customTier: tier.custom,
            referredVaults: vaults.length,
            activeVaults: active,
            paidYears,
            estimatedEarnedLamports: Math.floor((paidYears * fee * bps) / 10_000),
        });
        setLoading(false);
    }, [address, readSdk, config, connection]);

    useEffect(() => {
        load();
    }, [load]);

    return { stats, loading, error, reload: load };
};
