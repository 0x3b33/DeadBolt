/**
 * Litepaper + roadmap copy. Inline markup supported by <RichText>:
 *   **bold**   and   `code`
 *
 * Naming: always "Emergency Kill Switch" (instant extraction to safe_wallet) and
 * "90-Day Claim" (lost-key & inheritance recovery to backup_wallet).
 */

export const LITEPAPER_TITLE = { lead: 'Isolated Panic Vault &', accent: '90-Day Recovery' };

export const LITEPAPER_HERO =
    'One isolated on-chain vault per purpose, two exits: the **Emergency Kill Switch** pulls everything to your safe wallet the moment a key is compromised, and the **90-Day Claim** hands it to your backup wallet if you lose access or pass away. V1 is laser-focused on self-custody protection.';

export const EXECUTIVE_SUMMARY =
    'Deadbolt is a 100% non-custodial Solana Anchor protocol that solves self-custody’s two biggest risks: real-time wallet compromise and permanent asset loss. Each vault is an isolated PDA with an Emergency Kill Switch (instant extraction to a pre-set safe wallet) and a 90-Day Claim (automatic lost-key and inheritance recovery to a pre-set backup wallet), turning institutional-grade custody controls into a one-click consumer primitive. V1 holds up to 10 SOL per vault and will be frozen on Mainnet; V2 will launch later as a separate program for larger vaults and staking.';

export interface Pillar {
    title: string;
    body: string;
}

export const PILLARS: Pillar[] = [
    {
        title: 'Emergency Kill Switch',
        body: 'Triggerable from either the owner wallet or the offline safe wallet, extracting 99.5% of SOL and every SPL token to `safe_wallet` in one move.',
    },
    {
        title: '90-Day Claim',
        body: 'Automatic inactivity countdown; if the owner loses keys or becomes incapacitated, funds unlock exclusively for the pre-designated `backup_wallet` (with optional automated Keeper Bot delivery).',
    },
    {
        title: 'Multi-Asset Vaults',
        body: 'Protects SOL, USDC, USDT and any classic SPL token in one vault. Staking yield (`JitoSOL`, `mSOL`) is reserved for **V2**, a separate contract, so V1 funds are never put to work.',
    },
    {
        title: 'Every Exit Locked to Your Wallets',
        body: 'Even a fully compromised owner hot key cannot withdraw funds back to itself. Normal withdrawals, vault closures and the Emergency Kill Switch pay out only to `safe_wallet`; the 90-Day Claim pays out only to `backup_wallet`. No instruction can send vault funds to the owner wallet or any other address.',
    },
    {
        title: 'Hard Per-Vault Cap & Free Exit',
        body: 'V1 enforces an on-chain **10 SOL cap per vault**, so worst-case exposure is strictly bounded once the program is frozen. Owners can close any vault for **0% fee**, sending its balance and storage rent to `safe_wallet`, which makes the future V1 → V2 move free. A closed vault ID can never be reopened.',
    },
    {
        title: 'Upfront Fee Receipt, Locked for Life',
        body: 'Clear itemized breakdown before signing: 0.15 SOL/yr via automatic vault Direct Debit, free check-ins and withdrawals, and a 0.5% fee only on Emergency Kill Switch or 90-Day Claim payouts. Each vault permanently locks in today’s 0.15 SOL/yr and 0.5% terms for life.',
    },
];

export interface Phase {
    phase: string;
    weeks: string;
    title: string;
    items: string[];
}

/** Total roadmap length shown on the Roadmap page. */
export const ROADMAP_WEEKS = 12;

export const PHASES: Phase[] = [
    {
        phase: 'Stage 1',
        weeks: 'Weeks 1–4',
        title: 'V1 Mainnet Launch, Third-Party Security Reviews & Frozen Contract',
        items: [
            '**Security Reviews alongside Launch:** Independent third-party reviews by **Raj**, **Pyro** and **Viraz** run in Weeks 1–4 in parallel with V1 Mainnet, plus static analysis (`Sec3 X-Ray`) and a live white-hat honeypot bounty.',
            '**Bounded & Immutable:** V1 ships with a hard on-chain **10 SOL per-vault cap**, per-vault locked fees, and a free 0%-fee close. After review the program is frozen (`Upgrade Authority: None`) and the revocation transaction is published in the Trust section.',
            '**Wallet Integration Path 1 (Native Discovery):** Register DeadBolt’s Program ID and domains (`deadboltapp.sns` + IPFS backup) with **Blowfish** and **Blockaid** so Phantom, Solflare, and Backpack natively verify transactions, and list DeadBolt inside the **Phantom Explore** dApp Directory.',
        ],
    },
    {
        phase: 'Stage 2',
        weeks: 'Weeks 5–8',
        title: 'Solana Blinks, Multi-Asset Polish & V2 Waitlist',
        items: [
            '**Wallet Integration Path 2 (In-Wallet Actions & Blinks):** Launch **Solana Actions & Blinks** so users can trigger their Emergency Kill Switch or 90-Day check-in directly inside Phantom’s activity feed or on X without opening a browser.',
            '**V2 Design (separate Program ID):** Larger vaults, Liquid Staking yield (`JitoSOL` / `mSOL`), wrapped BTC/ETH (`cbBTC`, `tBTC`, `wETH`) and Sharded Tripwire Vaults are specified for V2, never retrofitted into frozen V1.',
        ],
    },
    {
        phase: 'Stage 3',
        weeks: 'Weeks 9–12',
        title: 'V2 Audit, Multisig Governance & B2B Wallet SDK',
        items: [
            '**V2 & Governance:** Independent audit of the V2 program (via the **Solana Audit Subsidy Program**), protocol config moved to a **Squads Protocol multisig**, and optional Keeper Bot Auto-Delivery and Stealth Duress Mode.',
            '**Wallet Integration Path 3 (Permissionless `@deadbolt/sdk`):** Release an open-source TypeScript SDK with built-in **15% on-chain revenue sharing** (`?ref=PARTNER_WALLET`) so Solana wallets, portfolio trackers, and UK estate solicitors can embed DeadBolt natively with zero centralized API servers.',
        ],
    },
];
