/**
 * Solana JSON-RPC proxy for DeadBolt.
 * - Keeps the Helius key server-side (secret: HELIUS_RPC_URL, e.g. https://devnet.helius-rpc.com/?api-key=...).
 *   The browser only ever sees this function's URL, never the key.
 * - Without the secret it falls back to Solana's public devnet RPC, so the app keeps working.
 * - Only standard Solana RPC methods are forwarded (allowlist), with size/batch limits,
 *   so the key can't be used as an open relay for paid Helius-only APIs.
 * - Privacy: request bodies are forwarded as-is and never logged or stored.
 */

// @solana/web3.js sends a custom `solana-client` header on every request — it MUST be allowed,
// otherwise the browser's CORS preflight fails and every RPC call looks like "Network unavailable".
const BASE_ALLOWED_HEADERS = "Content-Type, Authorization, X-Client-Info, Apikey, Solana-Client, Accept";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": BASE_ALLOWED_HEADERS,
  "Access-Control-Max-Age": "86400",
};

/** Preflight: echo whatever headers the browser asks for, so future client headers never break CORS. */
const preflightHeaders = (req: Request) => {
  const requested = req.headers.get("Access-Control-Request-Headers");
  return {
    ...corsHeaders,
    "Access-Control-Allow-Headers": requested ? `${BASE_ALLOWED_HEADERS}, ${requested}` : BASE_ALLOWED_HEADERS,
  };
};

const PUBLIC_FALLBACK = "https://api.devnet.solana.com";
const MAX_BODY_BYTES = 512 * 1024;
const MAX_BATCH = 100;
const UPSTREAM_TIMEOUT_MS = 30_000;

const ALLOWED_METHODS = new Set([
  "getAccountInfo",
  "getBalance",
  "getBlock",
  "getBlockHeight",
  "getBlockTime",
  "getEpochInfo",
  "getFeeForMessage",
  "getFirstAvailableBlock",
  "getGenesisHash",
  "getHealth",
  "getInflationReward",
  "getStakeMinimumDelegation",
  "getLatestBlockhash",
  "getMinimumBalanceForRentExemption",
  "getMultipleAccounts",
  "getProgramAccounts",
  "getRecentPrioritizationFees",
  "getSignaturesForAddress",
  "getSignatureStatuses",
  "getSlot",
  "getTokenAccountBalance",
  "getTokenAccountsByDelegate",
  "getTokenAccountsByOwner",
  "getTokenLargestAccounts",
  "getTokenSupply",
  "getTransaction",
  "getVersion",
  "isBlockhashValid",
  "requestAirdrop",
  "sendTransaction",
  "simulateTransaction",
]);

type RpcRequest = { jsonrpc?: string; id?: unknown; method?: unknown; params?: unknown };

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", ...extra },
  });

const rpcError = (id: unknown, code: number, message: string) => ({
  jsonrpc: "2.0",
  id: id ?? null,
  error: { code, message },
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: preflightHeaders(req) });
  if (req.method !== "POST") return json(rpcError(null, -32600, "Method not allowed"), 405);

  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) return json(rpcError(null, -32600, "Request too large"), 413);

    let payload: RpcRequest | RpcRequest[];
    try {
      payload = JSON.parse(raw);
    } catch {
      return json(rpcError(null, -32700, "Parse error"), 400);
    }

    const calls = Array.isArray(payload) ? payload : [payload];
    if (calls.length === 0 || calls.length > MAX_BATCH) {
      return json(rpcError(null, -32600, `Batch must contain 1–${MAX_BATCH} requests`), 400);
    }
    const blocked = calls.find((c) => typeof c?.method !== "string" || !ALLOWED_METHODS.has(c.method as string));
    if (blocked) {
      return json(rpcError(blocked?.id, -32601, `Method not allowed: ${String(blocked?.method)}`), 400);
    }

    const secret = Deno.env.get("HELIUS_RPC_URL")?.trim();
    const upstream = secret || PUBLIC_FALLBACK;
    const tier = secret ? "private" : "public";

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(upstream, {
        method: "POST",
        headers: { "Content-Type": "application/json", accept: "application/json" },
        body: raw,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    const text = await res.text();
    return new Response(text, {
      status: res.status,
      headers: { ...corsHeaders, "Content-Type": "application/json", "X-Rpc-Tier": tier },
    });
  } catch (error) {
    // Never echo upstream URLs (they contain the key) — only a generic message.
    const aborted = (error as Error)?.name === "AbortError";
    console.error("solana-rpc proxy error:", aborted ? "upstream timeout" : (error as Error)?.name);
    return json(rpcError(null, -32603, aborted ? "Upstream RPC timeout" : "Upstream RPC unavailable"), 502);
  }
});
