/**
 * Privacy-first site analytics.
 * - No cookies, IPs, user agents or wallet addresses are ever sent.
 * - Visitor id is random and rotates every calendar month; session id lives in sessionStorage.
 * - Respects the browser's Do Not Track setting.
 */

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const VISITOR_KEY = 'deadbolt:vid';
const SESSION_KEY = 'deadbolt:sid';
const REF_KEY = 'deadbolt:ref';

export type ActionLabel =
    | 'create_vault'
    | 'deposit'
    | 'withdraw'
    | 'check_in'
    | 'update_timeout'
    | 'kill_switch'
    | 'claim_expired'
    | 'token_deposit'
    | 'token_withdraw'
    | 'sweep_tokens'
    | 'close_vault'
    | 'test_ping'
    | 'faucet';

export type ErrorKind = 'rejected' | 'insufficient_sol' | 'rpc_timeout' | 'network' | 'simulation' | 'program' | 'not_live' | 'unknown';

const uuid = () =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

const trackingDisabled = () =>
    !SUPABASE_URL ||
    !SUPABASE_ANON_KEY ||
    typeof window === 'undefined' ||
    navigator.doNotTrack === '1' ||
    (import.meta.env.DEV && /localhost|127\.0\.0\.1/.test(window.location.hostname));

/** Anonymous visitor id that resets each month (so long-term browsing can't be stitched together). */
const visitorId = () => {
    const month = new Date().toISOString().slice(0, 7);
    try {
        const [m, id] = (localStorage.getItem(VISITOR_KEY) ?? '').split('|');
        if (m === month && id) return id;
        const fresh = uuid();
        localStorage.setItem(VISITOR_KEY, `${month}|${fresh}`);
        return fresh;
    } catch {
        return uuid();
    }
};

/** Returns [sessionId, isNew]. */
const sessionId = (): [string, boolean] => {
    try {
        const existing = sessionStorage.getItem(SESSION_KEY);
        if (existing) return [existing, false];
        const fresh = uuid();
        sessionStorage.setItem(SESSION_KEY, fresh);
        return [fresh, true];
    } catch {
        return [uuid(), true];
    }
};

const SOURCE_RULES: [RegExp, string][] = [
    [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'twitter'],
    [/(^|\.)google\./, 'google'],
    [/(^|\.)bing\.com$/, 'bing'],
    [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
    [/(^|\.)(t\.me|telegram\.org)$/, 'telegram'],
    [/(^|\.)(discord\.com|discord\.gg)$/, 'discord'],
    [/(^|\.)reddit\.com$/, 'reddit'],
    [/(^|\.)github\.com$/, 'github'],
    [/(^|\.)linkedin\.com$|lnkd\.in$/, 'linkedin'],
    [/(^|\.)youtube\.com$|youtu\.be$/, 'youtube'],
    [/(^|\.)superteam\.fun$/, 'superteam'],
];

/** Coarse traffic source: utm_source wins, otherwise the referring site's category or host. */
const detectSource = (): string => {
    const utm = new URLSearchParams(window.location.search).get('utm_source');
    if (utm) return utm.toLowerCase().replace(/[^a-z0-9.:-]/g, '').slice(0, 40) || 'direct';
    if (!document.referrer) return 'direct';
    try {
        const host = new URL(document.referrer).hostname.replace(/^www\./, '').toLowerCase();
        if (host === window.location.hostname.replace(/^www\./, '')) return 'direct';
        for (const [re, name] of SOURCE_RULES) if (re.test(host)) return name;
        return host.slice(0, 48);
    } catch {
        return 'direct';
    }
};

const currentRef = () => {
    const fromUrl = new URLSearchParams(window.location.search).get('ref');
    return fromUrl?.trim() || localStorage.getItem(REF_KEY) || null;
};

interface Payload {
    event: 'pageview' | 'session_start' | 'wallet_connect' | 'action';
    path?: string;
    source?: string;
    ref_code?: string | null;
    label?: ActionLabel;
    ok?: boolean;
    error_kind?: ErrorKind;
    amount_sol?: number;
}

const send = (payload: Payload) => {
    if (trackingDisabled()) return;
    const [sid] = sessionId();
    fetch(`${SUPABASE_URL}/functions/v1/track`, {
        method: 'POST',
        keepalive: true,
        headers: { Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, visitor_id: visitorId(), session_id: sid }),
    }).catch(() => {
        /* analytics must never break the app */
    });
};

/** Call on every route change. Emits session_start (with source + ref) the first time per tab. */
export const trackPageview = (path: string) => {
    if (trackingDisabled()) return;
    const [, isNew] = sessionId();
    if (isNew) send({ event: 'session_start', path, source: detectSource(), ref_code: currentRef() });
    send({ event: 'pageview', path });
};

let walletTracked = false;
/** Once per session — records *that* a wallet connected, never which one. */
export const trackWalletConnect = () => {
    if (walletTracked) return;
    try {
        if (sessionStorage.getItem('deadbolt:wc')) return;
        sessionStorage.setItem('deadbolt:wc', '1');
    } catch {
        /* ignore */
    }
    walletTracked = true;
    send({ event: 'wallet_connect' });
};

export const trackAction = (label: ActionLabel, ok: boolean, opts: { amountSol?: number; error?: unknown } = {}) =>
    send({
        event: 'action',
        label,
        ok,
        amount_sol: ok ? opts.amountSol : undefined,
        error_kind: ok ? undefined : classifyError(opts.error),
    });

/** Maps raw or already-friendly error text to a coarse category (no message text is stored). */
export const classifyError = (error: unknown): ErrorKind => {
    const msg = error instanceof Error ? error.message : String(error ?? '');
    if (/cancelled|rejected|declined/i.test(msg)) return 'rejected';
    // Faucet rate limits / dry faucet are grouped under network (shown as "rate limited" in admin).
    if (/429|too many requests|rate.?limit|airdrop limit|faucet has run dry|Internal error/i.test(msg)) return 'network';
    if (/enough SOL|insufficient (funds|lamports)|InsufficientFunds|rent minimum/i.test(msg)) return 'insufficient_sol';
    if (/took too long|blockhash|block height exceeded|expired|timed? ?out/i.test(msg)) return 'rpc_timeout';
    if (/network|failed to fetch/i.test(msg)) return 'network';
    if (/simulate/i.test(msg)) return 'simulation';
    if (/isn't live|not live|InstructionFallbackNotFound/i.test(msg)) return 'not_live';
    if (msg) return 'program';
    return 'unknown';
};

/* ------------------------------------------------------------------ */
/* Admin read side                                                    */
/* ------------------------------------------------------------------ */

export interface SiteAnalytics {
    days: number;
    totals: { pageviews: number; visitors: number; sessions: number };
    daily: { day: string; views: number; visitors: number }[];
    pages: { path: string; views: number; visitors: number }[];
    sources: { source: string; sessions: number }[];
    funnel: { sessions: number; connected: number; tried_create: number; created: number };
    referrals: { ref_code: string; clicks: number; connected: number; created: number }[];
    features: { label: ActionLabel; total: number; ok: number; failed: number }[];
    errors: { label: ActionLabel; error_kind: ErrorKind; count: number; last_seen: string }[];
    deposits: {
        vaults_created: number;
        avg_initial_sol: number | null;
        median_initial_sol: number | null;
        top_ups: number;
        avg_top_up_sol: number | null;
        total_sol: number;
    };
}

export interface AdminProof {
    wallet: string;
    message: string;
    signature: string;
}

export const adminProofMessage = (wallet: string) => `DeadBolt admin analytics\nWallet: ${wallet}\nIssued: ${new Date().toISOString()}`;

export const fetchSiteAnalytics = async (proof: AdminProof, days: number): Promise<SiteAnalytics> => {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error('Analytics backend is not configured');
    const res = await fetch(`${SUPABASE_URL}/functions/v1/admin-analytics`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...proof, days }),
    });
    const data = await res.json();
    if (!res.ok) {
        const err = new Error(data?.error ?? `Request failed (${res.status})`);
        (err as Error & { status?: number }).status = res.status;
        throw err;
    }
    return data as SiteAnalytics;
};
