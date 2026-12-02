export type VaultRole = 'owner' | 'safe' | 'backup';

/** UI-friendly, already-decoded view of an on-chain Vault account. */
export interface VaultView {
    address: string;
    vaultId: string;
    owner: string;
    backupWallet: string;
    safeWallet: string;
    partnerWallet: string | null;
    timeoutSeconds: number;
    lastCheckIn: number;
    paidUntil: number;
    createdAt: number;
    isActive: boolean;
    /** Destination of the kill switch / claim sweep, once the vault is inactive. */
    sweptTo: string | null;
    /** Lamports above rent-exemption — i.e. the spendable vault balance. */
    balanceLamports: number;
    roles: VaultRole[];
}

export type ConfigStatus = 'loading' | 'ready' | 'missing' | 'error';

export interface ConfigView {
    admin: string;
    platformTreasury: string;
    annualFeeLamports: number;
    partnerBps: number;
    rescueFeeBps: number;
}

export interface CreateVaultInput {
    backupWallet: string;
    safeWallet: string;
    timeoutSeconds: number;
    initialDepositSol: number;
    partnerWallet: string | null;
}
