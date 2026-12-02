import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import nacl from "npm:tweetnacl@1.0.3";
import bs58 from "npm:bs58@6.0.0";

/**
 * Returns aggregated site analytics — only to the wallet stored as `admin` in the
 * on-chain DeadBolt config. The caller proves wallet ownership with a signed message.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const CONFIG_ADDRESS = "CkZx1adhhE5FnmX71MH6jmJGxrbd5icM3Doy4bryvHne";
const DEFAULT_RPC = "https://api.devnet.solana.com";
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

/** Reads `admin` (bytes 8..40, after the Anchor discriminator) from the config account. */
const fetchOnChainAdmin = async (): Promise<string | null> => {
  const rpc = Deno.env.get("SOLANA_RPC_URL") || DEFAULT_RPC;
  const res = await fetch(rpc, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [CONFIG_ADDRESS, { encoding: "base64" }] }),
  });
  const data = await res.json();
  const b64 = data?.result?.value?.data?.[0];
  if (!b64) return null;
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  if (bytes.length < 40) return null;
  return bs58.encode(bytes.slice(8, 40));
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const { wallet, message, signature, days } = await req.json();
    if (typeof wallet !== "string" || typeof message !== "string" || typeof signature !== "string") {
      return json({ error: "Missing signature" }, 401);
    }

    // Message format: "DeadBolt admin analytics\nWallet: <pk>\nIssued: <ISO>"
    const lines = message.split("\n");
    if (lines[0] !== "DeadBolt admin analytics" || lines[1] !== `Wallet: ${wallet}` || !lines[2]?.startsWith("Issued: ")) {
      return json({ error: "Invalid message" }, 401);
    }
    const issued = Date.parse(lines[2].slice(8));
    if (!Number.isFinite(issued) || Date.now() - issued > MAX_AGE_MS || issued - Date.now() > 5 * 60 * 1000) {
      return json({ error: "Signature expired" }, 401);
    }

    const ok = nacl.sign.detached.verify(new TextEncoder().encode(message), bs58.decode(signature), bs58.decode(wallet));
    if (!ok) return json({ error: "Bad signature" }, 401);

    const admin = await fetchOnChainAdmin();
    if (!admin || admin !== wallet) return json({ error: "Not the protocol admin" }, 403);

    const d = Math.max(1, Math.min(365, Number(days) || 30));
    const { data, error } = await supabase.rpc("site_analytics_summary", { p_days: d });
    if (error) return json({ error: error.message }, 500);
    return json(data);
  } catch (error) {
    return json({ error: (error as Error).message }, 500);
  }
});
