/*
  # Privacy-first site analytics for DeadBolt

  1. New Tables
    - `site_events`
      - `id` (bigint identity, primary key)
      - `created_at` (timestamptz)
      - `event` (text) — pageview | session_start | wallet_connect | action
      - `path` (text) — page path only, no query string
      - `source` (text) — traffic source category (twitter, google, direct, ...)
      - `ref_code` (text) — partner referral code from ?ref= (a public partner wallet)
      - `visitor_id` (text) — random anonymous id, rotates monthly, never linked to a wallet
      - `session_id` (text) — random per-tab id
      - `label` (text) — feature name for `action` events (check_in, kill_switch, ...)
      - `ok` (boolean) — whether an action succeeded
      - `error_kind` (text) — coarse failure category (rejected, insufficient_sol, rpc_timeout, ...)
      - `amount_sol` (numeric) — SOL amount for vault creation / deposits
    - No IP addresses, user agents or wallet addresses are stored.

  2. Security
    - RLS enabled with NO policies: anon/authenticated clients cannot read or write.
      Writes go through the `track` edge function and reads through `admin-analytics`
      (both use the service role server-side).

  3. Functions
    - `site_analytics_summary(p_days int)` returns aggregated JSON for the admin dashboard.
      Execute is revoked from public/anon/authenticated and granted only to service_role.
*/

CREATE TABLE IF NOT EXISTS site_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  event text NOT NULL,
  path text,
  source text,
  ref_code text,
  visitor_id text NOT NULL,
  session_id text NOT NULL,
  label text,
  ok boolean,
  error_kind text,
  amount_sol numeric
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'site_events' AND rowsecurity = true
  ) THEN
    ALTER TABLE site_events ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'site_events' AND indexname = 'idx_site_events_created_at'
  ) THEN
    CREATE INDEX idx_site_events_created_at ON site_events(created_at);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'site_events' AND indexname = 'idx_site_events_event_created'
  ) THEN
    CREATE INDEX idx_site_events_event_created ON site_events(event, created_at);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION site_analytics_summary(p_days int DEFAULT 30)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
WITH win AS (
  SELECT * FROM site_events
  WHERE created_at >= date_trunc('day', now()) - make_interval(days => GREATEST(LEAST(p_days, 365), 1) - 1)
),
sess AS (
  SELECT session_id,
         max(ref_code) FILTER (WHERE event = 'session_start') AS ref_code,
         bool_or(event = 'wallet_connect') AS connected,
         bool_or(event = 'action' AND label = 'create_vault') AS tried_create,
         bool_or(event = 'action' AND label = 'create_vault' AND ok) AS created
  FROM win GROUP BY session_id
)
SELECT jsonb_build_object(
  'days', GREATEST(LEAST(p_days, 365), 1),
  'totals', (
    SELECT jsonb_build_object(
      'pageviews', count(*) FILTER (WHERE event = 'pageview'),
      'visitors', count(DISTINCT visitor_id),
      'sessions', count(DISTINCT session_id)
    ) FROM win
  ),
  'daily', (
    SELECT coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'views', coalesce(x.views, 0), 'visitors', coalesce(x.visitors, 0)) ORDER BY d.day), '[]'::jsonb)
    FROM generate_series(
      date_trunc('day', now()) - make_interval(days => GREATEST(LEAST(p_days, 365), 1) - 1),
      date_trunc('day', now()), interval '1 day') AS d(day)
    LEFT JOIN (
      SELECT date_trunc('day', created_at) AS day,
             count(*) FILTER (WHERE event = 'pageview') AS views,
             count(DISTINCT visitor_id) AS visitors
      FROM win GROUP BY 1
    ) x ON x.day = d.day
  ),
  'pages', (
    SELECT coalesce(jsonb_agg(p ORDER BY (p->>'views')::int DESC), '[]'::jsonb) FROM (
      SELECT jsonb_build_object('path', path, 'views', count(*), 'visitors', count(DISTINCT visitor_id)) AS p
      FROM win WHERE event = 'pageview' GROUP BY path ORDER BY count(*) DESC LIMIT 20
    ) s
  ),
  'sources', (
    SELECT coalesce(jsonb_agg(s ORDER BY (s->>'sessions')::int DESC), '[]'::jsonb) FROM (
      SELECT jsonb_build_object('source', coalesce(source, 'direct'), 'sessions', count(*)) AS s
      FROM win WHERE event = 'session_start' GROUP BY coalesce(source, 'direct') ORDER BY count(*) DESC LIMIT 15
    ) s
  ),
  'funnel', (
    SELECT jsonb_build_object(
      'sessions', count(*),
      'connected', count(*) FILTER (WHERE connected),
      'tried_create', count(*) FILTER (WHERE tried_create),
      'created', count(*) FILTER (WHERE created)
    ) FROM sess
  ),
  'referrals', (
    SELECT coalesce(jsonb_agg(r ORDER BY (r->>'created')::int DESC, (r->>'clicks')::int DESC), '[]'::jsonb) FROM (
      SELECT jsonb_build_object(
        'ref_code', ref_code,
        'clicks', count(*),
        'connected', count(*) FILTER (WHERE connected),
        'created', count(*) FILTER (WHERE created)
      ) AS r
      FROM sess WHERE ref_code IS NOT NULL GROUP BY ref_code ORDER BY count(*) FILTER (WHERE created) DESC, count(*) DESC LIMIT 25
    ) s
  ),
  'features', (
    SELECT coalesce(jsonb_agg(f ORDER BY (f->>'total')::int DESC), '[]'::jsonb) FROM (
      SELECT jsonb_build_object('label', label, 'total', count(*), 'ok', count(*) FILTER (WHERE ok), 'failed', count(*) FILTER (WHERE NOT ok)) AS f
      FROM win WHERE event = 'action' AND label IS NOT NULL GROUP BY label
    ) s
  ),
  'errors', (
    SELECT coalesce(jsonb_agg(e ORDER BY (e->>'count')::int DESC), '[]'::jsonb) FROM (
      SELECT jsonb_build_object('label', label, 'error_kind', coalesce(error_kind, 'unknown'), 'count', count(*), 'last_seen', max(created_at)) AS e
      FROM win WHERE event = 'action' AND ok = false GROUP BY label, coalesce(error_kind, 'unknown') ORDER BY count(*) DESC LIMIT 30
    ) s
  ),
  'deposits', (
    SELECT jsonb_build_object(
      'vaults_created', count(*) FILTER (WHERE label = 'create_vault'),
      'avg_initial_sol', avg(amount_sol) FILTER (WHERE label = 'create_vault'),
      'median_initial_sol', percentile_cont(0.5) WITHIN GROUP (ORDER BY amount_sol) FILTER (WHERE label = 'create_vault'),
      'top_ups', count(*) FILTER (WHERE label = 'deposit'),
      'avg_top_up_sol', avg(amount_sol) FILTER (WHERE label = 'deposit'),
      'total_sol', coalesce(sum(amount_sol), 0)
    ) FROM win WHERE event = 'action' AND ok AND amount_sol IS NOT NULL
  )
);
$$;

REVOKE ALL ON FUNCTION site_analytics_summary(int) FROM PUBLIC;
REVOKE ALL ON FUNCTION site_analytics_summary(int) FROM anon;
REVOKE ALL ON FUNCTION site_analytics_summary(int) FROM authenticated;
GRANT EXECUTE ON FUNCTION site_analytics_summary(int) TO service_role;
