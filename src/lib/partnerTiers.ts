import { AnchorProvider, Program } from '@coral-xyz/anchor';
import { PublicKey, SystemProgram, type Connection } from '@solana/web3.js';
import IDL from '../idl/deadboltIDL.json';
import { configAddress, programId } from './configAddress';
import type { PartnerTierData } from './deadbolt';
import { friendlyError } from './errors';

/**
 * PartnerTier PDA helpers ("partner", partner_wallet). Kept out of deadbolt.ts so the main SDK
 * stays small. A tier overrides config.partner_bps for every vault referred by that partner —
 * on create_vault and on every annual renewal. Partners never earn from rescue fees.
 */
const PROGRAM_ID = new PublicKey(programId);
const CONFIG = new PublicKey(configAddress);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const programFor = (provider: AnchorProvider) => new Program(IDL as any, provider);

export const derivePartnerTierPda = (partner: PublicKey) =>
    PublicKey.findProgramAddressSync([Buffer.from('partner'), partner.toBuffer()], PROGRAM_ID)[0];

/** All PartnerTier accounts on the program (single getProgramAccounts). */
export const fetchPartnerTiers = async (connection: Connection): Promise<PartnerTierData[]> => {
    // Read-only provider: no signing needed for account decoding.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const provider = new AnchorProvider(connection, { publicKey: PublicKey.default } as any, { commitment: 'confirmed' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await (programFor(provider).account as any).partnerTier.all();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return rows.map((r: any) => ({
        address: r.publicKey.toBase58(),
        partnerWallet: r.account.partnerWallet.toBase58(),
        customBps: r.account.customBps,
        isActive: r.account.isActive,
    }));
};

type TxResult = { success: boolean; data?: { signature: string }; error?: string };

const sendChecked = async (provider: AnchorProvider, builder: { rpc: (o: object) => Promise<string> }) => {
    const sig = await builder.rpc({ skipPreflight: false, commitment: 'confirmed' });
    const status = await provider.connection.getSignatureStatus(sig, { searchTransactionHistory: true });
    if (status.value?.err) throw new Error(`Transaction failed on-chain: ${JSON.stringify(status.value.err)}`);
    return sig;
};

const parsePartner = (value: string): PublicKey | null => {
    try {
        const k = new PublicKey(value.trim());
        return k.equals(PublicKey.default) ? null : k;
    } catch {
        return null;
    }
};

/** Policy cap for VIP tiers: 50%. The program accepts up to 10,000 bps, the app never sends more than this. */
export const MAX_PARTNER_TIER_BPS = 5_000;

/** Admin-only: create or update a partner's custom commission (0–5,000 bps by policy). */
export const setPartnerTier = async (provider: AnchorProvider, partnerWallet: string, customBps: number): Promise<TxResult> => {
    const admin = provider.publicKey;
    if (!admin) return { success: false, error: 'Wallet not connected' };
    const partner = parsePartner(partnerWallet);
    if (!partner) return { success: false, error: 'Invalid partner address' };
    if (!Number.isInteger(customBps) || customBps
