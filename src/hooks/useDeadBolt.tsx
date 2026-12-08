import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AnchorProvider } from '@coral-xyz/anchor';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js';
import { ToastAction } from '@/components/ui/toast';
import { useToast } from '@/hooks/use-toast';
import { DeadBoltSDK, type TokenHolding, type UpdateConfigParams } from '@/lib/deadbolt';
import { closeVault as closeVaultTx, getVaultsForWalletTolerant, pingDestinations as pingDestinationsTx, type LockedVaultData, type PingResult } from '@/lib/vaultLifecycle';
import { atomicSweep, type SweepTxData } from '@/lib/atomicSweep';
import { explorerTx } from '@/lib/constants';
import { friendlyError } from '@/lib/errors';
import { trackAction, type ActionLabel } from '@/lib/analytics';
import { clearPartnerTier, setPartnerTier } from '@/lib/partnerTiers';
import type { ConfigStatus, ConfigView, CreateVaultInput, VaultRole, VaultView } from '@/lib/vaultTypes';

type TxFn = () => Promise<{ success: boolean; data?: { signature: string } & Partial<SweepTxData>; error?: string }>;

interface DeadBoltContextValue {
    sdk: DeadBoltSDK | null;
    /** Works without a wallet — use for reads. */
    readSdk: DeadBoltSDK;
    config: ConfigView | null;
    configStatus: ConfigStatus;
    refreshConfig: () => Promise<void>;
    vaults: VaultView[];
    loadingVaults: boolean;
    walletBalance: number;
    /** `"create"`, `"admin:*"` or `"<vaultAddress>:<action>"` while a transaction is in flight. */
    pending: string | null;
    refresh: () => Promise<void>;
    createVault: (input: CreateVaultInput) => Promise<boolean>;
    deposit: (vault: VaultView, sol: number) => Promise<boolean>;
    withdraw: (vault: VaultView, sol: number) => Promise<boolean>;
    checkIn: (vault: VaultView) => Promise<boolean>;
    /** Free (gas only): change the check-in timer and reset it. */
    updateTimeout: (vault: VaultView, seconds: number) => Promise<boolean>;
    /**
     * SOL + every SPL token are swept in ONE transaction where possible.
     * `onDone` fires once it confirms (used for the valuation receipt).
     */
    triggerKillSwitch: (vault: VaultView, onDone?: (data: SweepTxData) => void) => Promise<boolean>;
    claimExpired: (vault: VaultView, onDone?: (data: SweepTxData) => void) => Promise<boolean>;
    depositToken: (vault: VaultView, source: TokenHolding, rawAmount: string) => Promise<boolean>;
    withdrawToken: (vault: VaultView, mint: string, rawAmount: string) => Promise<boolean>;
    sweepTokens: (vault: VaultView, mint: string) => Promise<boolean>;
    /** Owner-only free exit: 100% SOL + storage rent to the vault's safe wallet, 0% protocol fee. */
    closeVault: (vault: VaultView) => Promise<boolean>;
    /** Destination test ping (0.0001 SOL each, or the rent minimum for brand-new wallets). Returns the result or null. */
    pingDestinations: (addresses: string[]) => Promise<PingResult | null>;
    initializeConfig: (annualFeeSol: number, partnerBps: number) => Promise<boolean>;
    updateConfig: (params: UpdateConfigParams) => Promise<boolean>;
    /** Admin: custom commission for one partner (PartnerTier PDA). */
    setPartnerTier: (partner: string, bps: number) => Promise<boolean>;
    /** Admin: close the tier so the partner earns the global default again. */
    clearPartnerTier: (partner: string) => Promise<boolean>;
}

const DeadBoltContext = createContext<DeadBoltContextValue | null>(null);

/** Read-only provider used before a wallet connects (enables loading the config). */
const readOnlyWallet = {
    publicKey: PublicKey.default,
    signTransaction: async () => {
        throw new Error('Wallet not connected');
    },
    signAllTransactions: async () => {
        throw new Error('Wallet not connected');
    },
};

export const DeadBoltProvider = ({ children }: { children: ReactNode }) => {
    const { connection } = useConnection();
    const { publicKey, signTransaction, signAllTransactions } = useWallet();
    const { toast } = useToast();

    const [config, setConfig] = useState<ConfigView | null>(null);
    const [configStatus, setConfigStatus] = useState<ConfigStatus>('loading');
    const [vaults, setVaults] = useState<VaultView[]>([]);
    const [loadingVaults, setLoadingVaults] = useState(false);
    const [walletBalance, setWalletBalance] = useState(0);
    const [pending, setPending] = useState<string | null>(null);

    const walletProvider = useMemo(() => {
        if (!publicKey || !signTransaction || !signAllTransactions) return null;
        return new AnchorProvider(connection, { publicKey, signTransaction, signAllTransactions }, { commitment: 'confirmed', skipPreflight: true });
    }, [connection, publicKey, signTransaction, signAllTransactions]);

    const sdk = useMemo(() => (walletProvider ? new DeadBoltSDK(walletProvider) : null), [walletProvider]);

    const readSdk = useMemo(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        () => new DeadBoltSDK(new AnchorProvider(connection, readOnlyWallet as any, { commitment: 'confirmed' })),
        [connection],
    );

    // Global config (fee, treasury, admin) — loads even without a wallet.
    const refreshConfig = useCallback(async () => {
        const res = await readSdk.getConfig();
        if (res.success && res.data) {
            setConfig({
                admin: res.data.admin.toBase58(),
                platformTreasury: res.data.platformTreasury.toBase58(),
                annualFeeLamports: res.data.annualFeeLamports.toNumber(),
                partnerBps: res.data.partnerBps,
                rescueFeeBps: res.data.rescueFeeBps,
            });
            setConfigStatus('ready');
            return;
        }
        const exists = await readSdk.configAccountExists();
        setConfig(null);
        setConfigStatus(exists === false ? 'missing' : 'error');
        if (exists !== false) console.error('[DeadBolt] config load failed:', res.error);
    }, [readSdk]);

    useEffect(() => {
        refreshConfig();
    }, [refreshConfig]);

    const refresh = useCallback(async () => {
        if (!sdk || !publicKey) {
            setVaults([]);
            setWalletBalance(0);
            return;
        }
        setLoadingVaults(true);
        try {
            const [vRes, bRes] = await Promise.all([
                walletProvider ? getVaultsForWalletTolerant(walletProvider, publicKey) : sdk.getVaultsForWallet(publicKey),
                sdk.fetchSolBalance(publicKey),
            ]);
            if (bRes.success) setWalletBalance(bRes.data ?? 0);
            if (vRes.success) {
                const me = publicKey.toBase58();
                setVaults(
                    (vRes.data ?? []).map(({ publicKey: pk, account: a, spendableLamports }) => {
                        const roles: VaultRole[] = [];
                        if (a.owner.toBase58() === me) roles.push('owner');
                        if (a.safeWallet.toBase58() === me) roles.push('safe');
                        if (a.backupWallet.toBase58() === me) roles.push('backup');
                        return {
                            address: pk.toBase58(),
                            vaultId: a.vaultId.toString(),
                            owner: a.owner.toBase58(),
                            backupWallet: a.backupWallet.toBase58(),
                            safeWallet: a.safeWallet.toBase58(),
                            partnerWallet: a.partnerWallet ? a.partnerWallet.toBase58() : null,
                            timeoutSeconds: a.timeoutSeconds.toNumber(),
                            lastCheckIn: a.lastCheckIn.toNumber(),
                            paidUntil: a.paidUntil.toNumber(),
                            createdAt: a.createdAt.toNumber(),
                            isActive: a.isActive,
                            sweptTo: a.sweptTo ? a.sweptTo.toBase58() : null,
                            balanceLamports: spendableLamports,
                            lockedAnnualFeeLamports: (a as LockedVaultData).lockedAnnualFee?.toNumber() ?? null,
                            // 0 = vault written before the hardening upgrade (field didn't exist) → fall back to config.
                            lockedRescueFeeBps: (a as LockedVaultData).lockedRescueFeeBps || null,
                            roles,
                        };
                    }),
                );
            } else {
                toast({ title: 'Could not load vaults', description: vRes.error, variant: 'destructive' });
            }
        } finally {
            setLoadingVaults(false);
        }
    }, [sdk, walletProvider, publicKey, toast]);

    useEffect(() => {
        refresh();
    }, [refresh]);

    /** Shared transaction runner: pending state, toasts, refresh. */
    const run = useCallback(
        async (
            key: string,
            label: string,
            fn: TxFn,
            failTitle = "Transaction didn't go through",
            meta?: { action: ActionLabel; amountSol?: number; onDone?: (data: SweepTxData) => void },
        ) => {
            if (!sdk) {
                toast({ title: 'Connect your wallet first', variant: 'destructive' });
                return false;
            }
            setPending(key);
            try {
                const res = await fn();
                if (res.success && res.data) {
                    if (meta) trackAction(meta.action, true, { amountSol: meta.amountSol });
                    const sig = res.data.signature;
                    meta?.onDone?.({ bundledMints: [], leftoverMints: [], ...res.data });
                    const tokenCount = res.data.bundledMints?.length ?? 0;
                    toast({
                        title: tokenCount ? `${label} (SOL + ${tokenCount} token${tokenCount === 1 ? '' : 's'})` : label,
                        description: `Confirmed on Solana · ${sig.slice(0, 8)}…`,
                        action: (
                            <ToastAction altText="View on Solscan" onClick={() => window.open(explorerTx(sig), '_blank', 'noopener')}>
                                View on Solscan
                            </ToastAction>
                        ),
                    });
                    await refresh();
                    return true;
                }
                if (meta) trackAction(meta.action, false, { error: res.error });
                toast({ title: failTitle, description: res.error, variant: 'destructive' });
                return false;
            } catch (error) {
                console.error('[DeadBolt]', error);
                if (meta) trackAction(meta.action, false, { error });
                toast({ title: failTitle, description: friendlyError(error, 'Something went wrong'), variant: 'destructive' });
                return false;
            } finally {
                setPending(null);
            }
        },
        [sdk, toast, refresh],
    );

    const value: DeadBoltContextValue = {
        sdk,
        readSdk,
        config,
        configStatus,
        refreshConfig,
        vaults,
        loadingVaults,
        walletBalance,
        pending,
        refresh,
        createVault: (input) =>
            run('create', 'Vault created — your funds are locked on-chain', () =>
                sdk!.createVault({
                    backupWallet: input.backupWallet,
                    safeWallet: input.safeWallet,
                    partnerWallet: input.partnerWallet,
                    timeoutSeconds: input.timeoutSeconds,
                    initialDepositSol: input.initialDepositSol,
                    annualFeeLamports: input.annualFeeLamports,
                    rescueFeeBps: input.rescueFeeBps,
                }),
            "Couldn't create vault",
            { action: 'create_vault', amountSol: input.initialDepositSol }),
        deposit: (v, sol) =>
            run(`${v.address}:deposit`, 'Deposit confirmed', () => sdk!.deposit(new PublicKey(v.address), sol), undefined, {
                action: 'deposit',
                amountSol: sol,
            }),
        withdraw: (v, sol) =>
            run(
                `${v.address}:withdraw`,
                'Withdrawal sent to your Safe Cold Wallet',
                async () => {
                    // Withdrawals always land in the immutable safe wallet. A never-used address can't
                    // receive less than the rent-exempt minimum, so explain that before the wallet popup.
                    const [safeInfo, rentMin] = await Promise.all([
                        connection.getAccountInfo(new PublicKey(v.safeWallet), 'confirmed'),
                        connection.getMinimumBalanceForRentExemption(0),
                    ]);
                    if (!safeInfo && sol * LAMPORTS_PER_SOL < rentMin)
                        return {
                            success: false,
                            error: `Your Safe Cold Wallet has never been used, so it can't receive less than ${(rentMin / LAMPORTS_PER_SOL).toFixed(6)} SOL. Withdraw at least that much.`,
                        };
                    return sdk!.ownerWithdraw(new PublicKey(v.address), sol);
                },
                undefined,
                { action: 'withdraw' },
            ),
        checkIn: (v) =>
            run(`${v.address}:checkin`, 'Timer reset', () => sdk!.checkIn(new PublicKey(v.address)), undefined, { action: 'check_in' }),
        updateTimeout: (v, seconds) =>
            run(
                `${v.address}:timeout`,
                'Check-in timer updated — countdown restarted',
                () => sdk!.updateTimeout(new PublicKey(v.address), seconds),
                "Couldn't change the timer",
                { action: 'update_timeout' },
            ),
        triggerKillSwitch: (v, onDone) =>
            run(
                `${v.address}:kill`,
                'Kill switch executed — funds swept to safe wallet',
                () => atomicSweep(walletProvider!, sdk!, 'kill', new PublicKey(v.address)),
                'Kill switch failed',
                { action: 'kill_switch', onDone },
            ),
        claimExpired: (v, onDone) =>
            run(
                `${v.address}:claim`,
                'Vault claimed — funds released to backup wallet',
                () => atomicSweep(walletProvider!, sdk!, 'claim', new PublicKey(v.address)),
                "Couldn't claim vault",
                { action: 'claim_expired', onDone },
            ),
        depositToken: (v, source, raw) =>
            run(
                `${v.address}:tdep`,
                'Token deposit confirmed',
                () => sdk!.depositToken(new PublicKey(v.address), new PublicKey(source.mint), raw, new PublicKey(source.tokenAccount)),
                undefined,
                { action: 'token_deposit' },
            ),
        withdrawToken: (v, mint, raw) =>
            run(
                `${v.address}:twd:${mint}`,
                'Tokens sent to your Safe Cold Wallet',
                () => sdk!.ownerWithdrawToken(new PublicKey(v.address), new PublicKey(mint), raw, new PublicKey(v.safeWallet)),
                undefined,
                { action: 'token_withdraw' },
            ),
        sweepTokens: (v, mint) =>
            run(
                `${v.address}:sweep:${mint}`,
                'Tokens swept to destination wallet',
                () => sdk!.sweepTokens(new PublicKey(v.address), new PublicKey(mint)),
                undefined,
                { action: 'sweep_tokens' },
            ),
        closeVault: (v) =>
            run(
                `${v.address}:close`,
                'Vault closed — SOL and storage rent sent to your Safe Cold Wallet',
                () => closeVaultTx(walletProvider!, sdk!, new PublicKey(v.address)),
                "Couldn't close vault",
                { action: 'close_vault' },
            ),
        pingDestinations: async (addresses) => {
            if (!walletProvider) {
                toast({ title: 'Connect your wallet first', variant: 'destructive' });
                return null;
            }
            setPending('ping');
            try {
                const res = await pingDestinationsTx(walletProvider, addresses);
                trackAction('test_ping', res.success, { error: res.error });
                if (!res.success || !res.data) {
                    toast({ title: 'Test ping failed', description: res.error, variant: 'destructive' });
                    return null;
                }
                const sig = res.data.signature;
                toast({
                    title: 'Test ping confirmed',
                    description: 'Open each wallet and check the tiny deposit arrived.',
                    action: (
                        <ToastAction altText="View on Solscan" onClick={() => window.open(explorerTx(sig), '_blank', 'noopener')}>
                            View on Solscan
                        </ToastAction>
                    ),
                });
                refresh();
                return res.data;
            } finally {
                setPending(null);
            }
        },
        initializeConfig: async (feeSol, bps) => {
            const ok = await run('admin:init', 'Protocol config initialized', () => sdk!.initializeConfig(feeSol, bps));
            if (ok) await refreshConfig();
            return ok;
        },
        updateConfig: async (params) => {
            const ok = await run('admin:update', 'Config updated', () => sdk!.updateConfig(params));
            if (ok) await refreshConfig();
            return ok;
        },
        setPartnerTier: (partner, bps) =>
            run(`tier:${partner}`, `Partner commission set to ${bps / 100}%`, () => setPartnerTier(walletProvider!, partner, bps), "Couldn't update tier"),
        clearPartnerTier: (partner) =>
            run(`tier:${partner}`, 'Partner reset to the default rate', () => clearPartnerTier(walletProvider!, partner), "Couldn't reset tier"),
    };

    return <DeadBoltContext.Provider value={value}>{children}</DeadBoltContext.Provider>;
};

export const useDeadBolt = () => {
    const ctx = useContext(DeadBoltContext);
    if (!ctx) throw new Error('useDeadBolt must be used inside <DeadBoltProvider>');
    return ctx;
};
