import { useCallback, useEffect, useMemo, useState } from 'react';
import { useConnection } from '@solana/wallet-adapter-react';
import { useDeadBolt } from '@/hooks/useDeadBolt';
import { fetchCreationPartnerShares, fetchVaultTokens } from '@/lib/adminAnalytics';
import type { ActivityEntry, PartnerTierData, TokenHolding, TokenMeta } from '@/lib/deadbolt';
import { fetchPartnerTiers } from '@/lib/partnerTiers';

export type AdminVaultStatus = 'active' | 'expiring' | 'expired' | 'swept';

export interface AdminVaultRow {
    address: string;
    vaultId: string;
    owner: string;
    backupWallet: string;
    safeWallet: string;
    partnerWallet: string | null;
    balanceLamports: number;
    status: AdminVaultStatus;
    deadline: number;
    timeoutSeconds: number;
    createdAt: number;
    paidUntil: number;
}

/** "Expiring" = active with less than 7 days until the check-in deadline. */
export const EXPIRING_WINDOW = 7 * 86_400;
const PAGE = 100;
/** Ledger history cap per refresh (keeps free RPC tiers happy). Older pages load on demand. */
const HISTORY_CAP = 600;

/** Protocol-wide vault, token, partner and ledger data — 100% Solana RPC (no database). */
export const useProtocolMonitor = () => {
    const { readSdk } = useDeadBolt();
    const { connection } = useConnection();

    const [vaults, setVaults] = useState<AdminVaultRow[]>([]);
    const [vaultsLoading, setVaultsLoading] = useState(true);
    const [vaultsError, setVaultsError] = useState<string | null>(null);

    const [tokens, setTokens] = useState<Record<string, TokenHolding[]>>({});
    const [tokenMeta, setTokenMeta] = useState<Record<string, TokenMeta>>({});
    const [tokensLoading, setTokensLoading] = useState(true);

    const [activity, setActivity] = useState<ActivityEntry[]>([]);
    const [activityLoading, setActivityLoading] = useState(true);
    const [activityError, setActivityError] = useState<string | null>(null);
    const [cursor, setCursor] = useState<string | null>(null);
    const [hasMore, setHasMore] = useState(false);

    const [tiers, setTiers] = useState<PartnerTierData[]>([]);
    const [partnerEarned, setPartnerEarned] = useState<Map<string, number>>(new Map());
    const [earnedLoading, setEarnedLoading] = useState(true);

    const loadVaults = useCallback(async () => {
        setVaultsLoading(true);
        setVaultsError(null);
        const res = await readSdk.getAllVaults();
        let rows: AdminVaultRow[] = [];
        if (res.success) {
            const now = Math.floor(Date.now() / 1000);
            rows = (res.data ?? []).map(({ publicKey, account: a, spendableLamports }) => {
                const deadline = a.lastCheckIn.toNumber() + a.timeoutSeconds.toNumber();
                const status: AdminVaultStatus = !a.isActive
                    ? 'swept'
                    : now > deadline
                      ? 'expired'
                      : deadline - now < EXPIRING_WINDOW
                        ? 'expiring'
                        : 'active';
                return {
                    address: publicKey.toBase58(),
                    vaultId: a.vaultId.toString(),
                    owner: a.owner.toBase58(),
                    backupWallet: a.backupWallet.toBase58(),
                    safeWallet: a.safeWallet.toBase58(),
                    partnerWallet: a.partnerWallet ? a.partnerWallet.toBase58() : null,
                    balanceLamports: spendableLamports,
                    status,
                    deadline,
                    timeoutSeconds: a.timeoutSeconds.toNumber(),
                    createdAt: a.createdAt.toNumber(),
                    paidUntil: a.paidUntil.toNumber(),
                };
            });
            setVaults(rows);
        } else {
            setVaultsError(res.error ?? 'Failed to load vaults');
        }
        setVaultsLoading(false);
        return rows;
    }, [readSdk]);

    const loadTokens = useCallback(
        async (rows: AdminVaultRow[]) => {
            setTokensLoading(true);
            try {
                const map = await fetchVaultTokens(readSdk, rows.filter((r) => r.status !== 'swept').map((r) => r.address));
                setTokens(map);
                const mints = [...new Set(Object.values(map).flat().map((t) => t.mint))];
                if (mints.length) setTokenMeta(await readSdk.getTokenMetadata(mints));
            } catch (e) {
                console.warn('[DeadBolt] vault token scan failed', e);
            }
            setTokensLoading(false);
        },
        [readSdk],
    );

    /** Walks program signatures newest → oldest until history ends or the cap is hit. */
    const loadHistory = useCallback(async () => {
        setActivityLoading(true);
        setActivityError(null);
        const all: ActivityEntry[] = [];
        let before: string | undefined;
        let more = true;
        let sigCount = 0;
        while (more && sigCount < HISTORY_CAP) {
            const res = await readSdk.getRecentActivity(PAGE, before);
            if (!res.success || !res.data) {
                setActivityError(res.error ?? 'Failed to load activity');
                break;
            }
            all.push(...res.data.entries);
            before = res.data.cursor ?? undefined;
            more = res.data.hasMore;
            sigCount += PAGE;
            setActivity([...all]);
        }
        setCursor(before ?? null);
        setHasMore(more);
        setActivityLoading(false);
        return all;
    }, [readSdk]);

    const loadMore = useCallback(async () => {
        if (!cursor) return;
        setActivityLoading(true);
        const res = await readSdk.getRecentActivity(PAGE, cursor);
        if (res.success && res.data) {
            setActivity((prev) => [...prev, ...res.data!.entries]);
            setCursor(res.data.cursor);
            setHasMore(res.data.hasMore);
        } else setActivityError(res.error ?? 'Failed to load activity');
        setActivityLoading(false);
    }, [readSdk, cursor]);

    const loadTiers = useCallback(async () => {
        try {
            setTiers(await fetchPartnerTiers(connection));
        } catch (e) {
            console.warn('[DeadBolt] partner tiers load failed', e);
        }
    }, [connection]);

    const refreshAll = useCallback(async () => {
        setEarnedLoading(true);
        loadTiers();
        const [rows, history] = await Promise.all([loadVaults(), loadHistory()]);
        loadTokens(rows);
        try {
            const partnerOf = new Map(rows.filter((r) => r.partnerWallet).map((r) => [r.address, r.partnerWallet!]));
            setPartnerEarned(await fetchCreationPartnerShares(connection, history, partnerOf));
        } catch (e) {
            console.warn('[DeadBolt] partner commission scan failed', e);
        }
        setEarnedLoading(false);
    }, [connection, loadTiers, loadVaults, loadHistory, loadTokens]);

    useEffect(() => {
        refreshAll();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [readSdk]);

    const busy = vaultsLoading || activityLoading || tokensLoading || earnedLoading;

    return useMemo(
        () => ({
            vaults,
            vaultsLoading,
            vaultsError,
            tokens,
            tokenMeta,
            tokensLoading,
            activity,
            activityLoading,
            activityError,
            hasMore,
            loadMore,
            tiers,
            reloadTiers: loadTiers,
            partnerEarned,
            earnedLoading,
            busy,
            refreshAll,
        }),
        [vaults, vaultsLoading, vaultsError, tokens, tokenMeta, tokensLoading, activity, activityLoading, activityError, hasMore, loadMore, tiers, loadTiers, partnerEarned, earnedLoading, busy, refreshAll],
    );
};

export type ProtocolMonitorData = ReturnType<typeof useProtocolMonitor>;
