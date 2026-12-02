/** The program is only deployed on devnet today — keep this `devnet` until the Mainnet launch. */
export const CLUSTER: string = (import.meta.env.VITE_SOLANA_NETWORK as string | undefined)?.trim() || 'devnet';

const PUBLIC_RPC: Record<string, string> = {
    devnet: 'https://api.devnet.solana.com',
    'mainnet-beta': 'https://api.mainnet-beta.solana.com',
    mainnet: 'https://api.mainnet-beta.solana.com',
    localnet: 'http://127.0.0.1:8899',
    localhost: 'http://127.0.0.1:8899',
};
const PUBLIC_CLUSTER_RPC = PUBLIC_RPC[CLUSTER] ?? PUBLIC_RPC.devnet;

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
const DIRECT_RPC = (import.meta.env.VITE_SOLANA_RPC_URL as string | undefined)?.trim();

/**
 * RPC routing — the private provider key (Helius) never reaches the browser:
 * 1. Supabase configured → `solana-rpc` edge function, which holds the key as the HELIUS_RPC_URL secret.
 * 2. Otherwise → VITE_SOLANA_RPC_URL (local dev only; anything in a VITE_ var is public), or
 * 3. Solana's public RPC for the cluster (keyless, rate-limited).
 */
export const RPC_PROXIED = !!SUPABASE_URL && !!SUPABASE_ANON_KEY && CLUSTER !== 'localnet' && CLUSTER !== 'localhost';
export const RPC_ENDPOINT: string = RPC_PROXIED
    ? `${SUPABASE_URL!.replace(/\/$/, '')}/functions/v1/solana-rpc`
    : DIRECT_RPC || PUBLIC_CLUSTER_RPC;

/**
 * Resilient fetch for the proxy: if the edge function is unreachable (CORS, outage, cold-start error)
 * or answers with a transport-level error, the same request is retried against the public cluster RPC.
 * JSON-RPC errors (e.g. a failed simulation) come back as HTTP 200 and are NOT retried.
 */
const proxyFetchWithFallback: typeof fetch = async (input, init) => {
    const toPublic = () => {
        const headers = { ...((init?.headers as Record<string, string> | undefined) ?? {}) };
        delete headers.Authorization;
        delete headers.apikey;
        return fetch(PUBLIC_CLUSTER_RPC, { ...init, headers });
    };
    try {
        const res = await fetch(input, init);
        if (res.ok || res.status === 429) return res;
        console.warn(`RPC proxy returned ${res.status} — falling back to public ${CLUSTER} RPC`);
        return toPublic();
    } catch (err) {
        console.warn('RPC proxy unreachable — falling back to public RPC', err);
        return toPublic();
    }
};

/** Connection options: auth headers for the proxy + public websocket for confirmations (no key needed). */
export const RPC_CONFIG = RPC_PROXIED
    ? {
          commitment: 'confirmed' as const,
          wsEndpoint: PUBLIC_CLUSTER_RPC.replace(/^http/, 'ws'),
          httpHeaders: { Authorization: `Bearer ${SUPABASE_ANON_KEY}`, apikey: SUPABASE_ANON_KEY! },
          fetch: proxyFetchWithFallback,
      }
    : { commitment: 'confirmed' as const };

/** The actual cluster URL behind the proxy, used only for devnet/mainnet detection below. */
const RPC_CLUSTER_HINT = RPC_PROXIED ? PUBLIC_CLUSTER_RPC : RPC_ENDPOINT;
export const IS_DEVNET = CLUSTER === 'devnet';
export const IS_MAINNET = CLUSTER === 'mainnet-beta' || CLUSTER === 'mainnet';

/** Public source of the on-chain program (shown in the footer for verification). */
export const GITHUB_REPO_URL = 'https://github.com/jrdbacosta/deadbolt-contracts';

/**
 * Test-only UI (e.g. the "1 Min (Test)" timer) is shown only on devnet or a local validator —
 * checked against both the configured cluster and the actual RPC URL, so a mainnet RPC always hides it.
 */
export const IS_TEST_CLUSTER =
    (CLUSTER === 'devnet' || CLUSTER === 'localnet' || CLUSTER === 'localhost') &&
    !/mainnet/i.test(RPC_CLUSTER_HINT) &&
    (/devnet/i.test(RPC_CLUSTER_HINT) || /localhost|127\.0\.0\.1/.test(RPC_CLUSTER_HINT));

export const DEFAULT_TIMEOUT_DAYS = 90;
export const DEFAULT_ANNUAL_FEE_SOL = 0.15;
export const RECOMMENDED_DEPOSIT_SOL = 0.3;
export const RESCUE_FEE_PCT = 0.5;
export const SECONDS_PER_DAY = 86_400;

/** Solscan links that respect the active cluster (no query param on mainnet). */
const clusterQuery = CLUSTER === 'mainnet-beta' || CLUSTER === 'mainnet' ? '' : `?cluster=${CLUSTER}`;
export const explorerTx = (sig: string) => `https://solscan.io/tx/${sig}${clusterQuery}`;
export const explorerAddress = (addr: string) => `https://solscan.io/account/${addr}${clusterQuery}`;

export const shortAddress = (addr: string, chars = 4) =>
    addr.length > chars * 2 + 3 ? `${addr.slice(0, chars)}…${addr.slice(-chars)}` : addr;

/** Public devnet faucet (fallback when the in-app airdrop is rate-limited). */
export const DEVNET_FAUCET_URL = 'https://faucet.solana.com';

/** Circle's devnet USDC faucet (user picks Solana Devnet + USDC on the page). */
export const DEVNET_USDC_FAUCET_URL = 'https://faucet.circle.com';

/** Official community links — the only channels DeadBolt operates. */
export const SUPPORT_LINKS = [
    { label: 'X', href: 'https://x.com/DeadBoltxyz' },
    { label: 'Telegram', href: 'https://t.me/deadboltapp' },
];

/** Converts a decimal string ("1.25") to raw base units as a digit string, or null if invalid. */
export const toRawAmount = (input: string, decimals: number): string | null => {
    const t = input.trim();
    if (!t || t === '.' || !/^\d*\.?\d*$/.test(t)) return null;
    const [whole, frac = ''] = t.split('.');
    if (frac.length > decimals) return null;
    return ((whole || '0') + frac.padEnd(decimals, '0')).replace(/^0+/, '') || '0';
};

/** Human label for a timeout, e.g. "90-Day", "1-Year", "1-Min". */
export const timeoutLabel = (seconds: number) => {
    if (seconds % (365 * SECONDS_PER_DAY) === 0) return `${seconds / (365 * SECONDS_PER_DAY)}-Year`;
    if (seconds >= SECONDS_PER_DAY) return `${Math.round(seconds / SECONDS_PER_DAY)}-Day`;
    if (seconds >= 3600) return `${Math.round(seconds / 3600)}-Hour`;
    return `${Math.max(1, Math.round(seconds / 60))}-Min`;
};
