/**
 * CoinGecko price proxy for DeadBolt.
 * - Keeps the paid Analyst key server-side (secret: COINGECKO_API_KEY). It never reaches the browser.
 * - With a key: pro-api.coingecko.com + `x-cg-pro-api-key` header. Without (or on Pro failure): public API.
 * - Privacy: callers only send a whitelisted coin id (and, for history, a timestamp).
 *   No wallet addresses or balances are received or logged.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const PRO_API = "https://pro-api.coingecko.com/api/v3";
const PUBLIC_API = "https://api.coingecko.com/api/v3";

const COINS = ["solana", "usd-coin", "tether", "coinbase-wrapped-btc", "wrapped-ethereum", "jito-staked-sol"];
const COIN_SET = new Set(COINS);

const PRICE_PATH =
  `/simple/price?ids=${COINS.join(",")}&vs_currencies=usd,gbp&include_24hr_change=true&include_last_updated_at=true`;

const PRICE_TTL = 60_000;
const FRESH_TTL = 10_000;
const CHART_TTL = 30 * 60_000;
const HISTORY_TTL = 24 * 60 * 60_000;
const CHART_POINTS = 60;
const HISTORY_MIN = 1_577_836_800;

const cache = new Map<string, { at: number; data: unknown; tier: string }>();

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const coingecko = async (path: string): Promise<{ data: unknown; tier: string }> => {
  const key = Deno.env.get("COINGECKO_API_KEY");
  if (key) {
    const res = await fetch(`${PRO_API}${path}`, { headers: { accept: "application/json", "x-cg-pro-api-key": key } });
    if (res.ok) return { data: await res.json(), tier: "pro" };
    console.warn(`CoinGecko Pro returned ${res.status}; falling back to the public API`);
  }
  const res = await fetch(`${PUBLIC_API}${path}`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`CoinGecko returned ${res.status}`);
  return { data: await res.json(), tier: "public" };
};

const downsample = (series: [number, number][]) => {
  if (!Array.isArray(series) || series.length === 0) return [];
  const step = Math.max(1, Math.floor(series.length / CHART_POINTS));
  const out = series.filter((_, i) => i % step === 0);
  if (out[out.length - 1] !== series[series.length - 1]) out.push(series[series.length - 1]);
  return out.map(([t, p]) => ({ t, p }));
};

const nearest = (series: [number, number][] | undefined, atMs: number): [number, number] | null => {
  if (!Array.isArray(series) || series.length === 0) return null;
  return series.reduce((best, cur) => (Math.abs(cur[0] - atMs) < Math.abs(best[0] - atMs) ? cur : best));
};

const historicalPrice = async (id: string, at: number) => {
  let tier = "public";
  const lookup = async (vs: "usd" | "gbp") => {
    for (const span of [3600, 2 * 86_400]) {
      const r = await coingecko(`/coins/${id}/market_chart/range?vs_currency=${vs}&from=${at - span}&to=${at + span}`);
      tier = r.tier;
      const point = nearest((r.data as { prices?: [number, number][] })?.prices, at * 1000);
      if (point) return point;
    }
    return null;
  };
  const [usd, gbp] = await Promise.all([lookup("usd"), lookup("gbp")]);
  return {
    data: { usd: usd?.[1] ?? null, gbp: gbp?.[1] ?? null, at: usd ? Math.round(usd[0] / 1000) : gbp ? Math.round(gbp[0] / 1000) : null },
    tier,
  };
};

const cached = async (key: string, ttl: number, load: () => Promise<{ data: unknown; tier: string }>) => {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return { ...hit, cached: true };
  try {
    const fresh = await load();
    const entry = { at: Date.now(), ...fresh };
    cache.set(key, entry);
    return { ...entry, cached: false };
  } catch (err) {
    if (hit) return { ...hit, cached: true, stale: true };
    throw err;
  }
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const type = body?.type;

    if (type === "prices") {
      const result = await cached("prices", body?.fresh === true ? FRESH_TTL : PRICE_TTL, () => coingecko(PRICE_PATH));
      return json({ data: result.data, tier: result.tier, fetched_at: result.at });
    }

    if (type === "chart") {
      const id = typeof body?.id === "string" ? body.id : "";
      if (!COIN_SET.has(id)) return json({ error: "Unsupported coin id" }, 400);
      const result = await cached(`chart:${id}`, CHART_TTL, async () => {
        const r = await coingecko(`/coins/${id}/market_chart?vs_currency=usd&days=30`);
        return { data: downsample((r.data as { prices?: [number, number][] })?.prices ?? []), tier: r.tier };
      });
      return json({ data: result.data, tier: result.tier, fetched_at: result.at });
    }

    if (type === "history") {
      const id = typeof body?.id === "string" ? body.id : "";
      const at = Math.floor(Number(body?.at));
      if (!COIN_SET.has(id)) return json({ error: "Unsupported coin id" }, 400);
      if (!Number.isFinite(at) || at < HISTORY_MIN || at > Date.now() / 1000 + 3600) return json({ error: "Invalid timestamp" }, 400);
      const result = await cached(`hist:${id}:${Math.floor(at / 300)}`, HISTORY_TTL, () => historicalPrice(id, at));
      return json({ data: result.data, tier: result.tier, fetched_at: result.at });
    }

    return json({ error: "Unknown request type" }, 400);
  } catch (error) {
    return json({ error: (error as Error).message }, 502);
  }
});
