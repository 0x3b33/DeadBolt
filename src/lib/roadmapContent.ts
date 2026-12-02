/**
 * Litepaper + roadmap copy. Inline markup supported by <RichText>:
 *   **bold**   and   `code`
 */

export const EXECUTIVE_SUMMARY =
    'Deadbolt is a 100% non-custodial Solana Anchor protocol that solves self-custody’s two biggest risks—permanent asset loss and real-time wallet compromise—while letting users earn native staking yield on protected funds. By combining an instant emergency Kill Switch, automated 90-day lost-key/inheritance recovery, and multi-vault tripwire sharding inside isolated PDA lockers, Deadbolt turns complex institutional custody into a one-click consumer primitive.';

export interface Pillar {
    title: string;
    body: string;
}

export const PILLARS: Pillar[] = [
    {
        title: 'Instant Emergency Kill Switch',
        body: 'Triggerable from either the primary wallet or offline Cold Safe Wallet, sweeping 99.5% of assets immediately to cold storage.',
    },
    {
        title: '90-Day Lost-Key & Inheritance Recovery',
        body: 'Automatic inactivity countdown; if the owner loses keys or becomes incapacitated, funds unlock exclusively for a pre-designated Backup Wallet (with optional automated Keeper Bot delivery).',
    },
    {
        title: 'Multi-Asset & Yield-Bearing Vaults',
        body: 'Supports SOL, USDC, USDT, wrapped BTC (`cbBTC`, `tBTC`), wrapped ETH (`wETH`), and liquid staked SOL (`JitoSOL`, `mSOL` at ~6–7% APY—allowing vault yield to cover the annual subscription).',
    },
    {
        title: 'Fortress & Whale Vault Sharding',
        body: 'Splits large balances across 5 to 20 isolated PDAs with withdrawal cooldowns and a global canary tripwire.',
    },
    {
        title: 'Upfront Fee & Yield Receipt',
        body: 'Clear itemized on-chain breakdown before signing (0.15 SOL/yr standard subscription via automatic vault Direct Debit, free check-ins/withdrawals, 0.5% rescue fee on emergency/expired payouts).',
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
        title: 'Guarded Mainnet, Security Hardening & Wallet Directory Listing',
        items: [
            '**Security First:** Complete static analysis (`Sec3 X-Ray`), launch Guarded Mainnet with a **1 SOL deposit cap** and **50-vault limit**, and fund a live white-hat honeypot bounty.',
            '**Wallet Integration Path 1 (Native Discovery):** Register DeadBolt’s Program ID and domains (`deadboltapp.sns` + IPFS backup) with **Blowfish** and **Blockaid** so Phantom, Solflare, and Backpack natively verify transactions, and list DeadBolt inside the **Phantom Explore** dApp Directory.',
        ],
    },
    {
        phase: 'Stage 2',
        weeks: 'Weeks 5–8',
        title: 'Multi-Asset Support, Liquid Staking & Solana Blinks',
        items: [
            '**Product Expansion:** Add SPL support for wrapped Bitcoin/Ethereum (`cbBTC`, `tBTC`, `wETH`), Liquid Staking yield (`JitoSOL` / `mSOL` via Jupiter Swap affiliate routing), and tiered Sharded Tripwire Vaults (5-shard and 10-shard Whale plans).',
            '**Wallet Integration Path 2 (In-Wallet Actions & Blinks):** Launch **Solana Actions & Blinks** so users can trigger their Emergency Kill Switch or 90-Day Check-In directly inside Phantom’s activity feed or on X without opening a browser.',
        ],
    },
    {
        phase: 'Stage 3',
        weeks: 'Weeks 9–12',
        title: 'Independent Audit, Multisig Immutability & B2B Wallet SDK',
        items: [
            '**Decentralization:** Complete a third-party code audit (via the **Solana Audit Subsidy Program**), transfer admin controls to a **Squads Protocol multisig**, and enable optional Keeper Bot Auto-Delivery and Stealth Duress Mode.',
            '**Wallet Integration Path 3 (Permissionless `@deadbolt/sdk`):** Release an open-source TypeScript SDK with built-in **30% on-chain revenue sharing** (`?ref=PARTNER_WALLET`) so Solana wallets, portfolio trackers, and UK estate solicitors can embed DeadBolt natively with zero centralized API servers.',
        ],
    },
];
