import { createClient } from "npm:@supabase/supabase-js@2.57.4";

/**
 * Privacy-first event ingestion. Stores no IP, user agent or wallet address —
 * only whitelisted, length-capped fields.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const EVENTS = new Set(["pageview", "session_start", "wallet_connect", "action"]);
const LABELS = new Set([
  "create_vault", "deposit", "withdraw", "check_in", "update_timeout", "kill_switch",
  "claim_expired", "token_deposit", "token_withdraw", "sweep_tokens", "faucet",
]);
const ERROR_KINDS = new Set([
  "rejected", "insufficient_sol", "rpc_timeout", "network", "simulation", "program", "not_live", "unknown",
]);

const str = (v: unknown, max: number, re?: RegExp): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim().slice(0, max);
  if (!t || (re && !re.test(t))) return null;
  return t;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json();
    const event = str(body?.event, 32);
    const visitor_id = str(body?.visitor_id, 64, /^[A-Za-z0-9-]+$/);
    const session_id = str(body?.session_id, 64, /^[A-Za-z0-9-]+$/);
    if (!event || !EVENTS.has(event) || !visitor_id || !session_id) return json({ error: "Invalid event" }, 400);

    const label = str(body?.label, 32);
    const errorKind = str(body?.error_kind, 32);
    const amount = typeof body?.amount_sol === "number" && Number.isFinite(body.amount_sol) && body.amount_sol >= 0 && body.amount_sol < 1e7
      ? Math.round(body.amount_sol * 1e4) / 1e4
      : null;

    const row = {
      event,
      visitor_id,
      session_id,
      path: str(body?.path, 120, /^\/[A-Za-z0-9/_-]*$/),
      source: str(body?.source, 48, /^[a-z0-9.:-]+$/),
      ref_code: str(body?.ref_code, 44, /^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
      label: event === "action" && label && LABELS.has(label) ? label : null,
      ok: event === "action" ? body?.ok === true : null,
      error_kind: event === "action" && body?.ok !== true ? (errorKind && ERROR_KINDS.has(errorKind) ? errorKind : "unknown") : null,
      amount_sol: event === "action" ? amount : null,
    };

    const { error } = await supabase.from("site_events").insert(row);
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true });
  } catch (error) {
    return json({ error: (error as Error).message }, 500);
  }
});
