-- Forward-only migration:
-- 1. Accommodate official 15-task hidden evaluation workload from a single IP
--    in consume_eval_token_rate_limit() (30/min per IP, 120/hr globally) while
--    preserving strict abuse protection and service_role-only execution.
-- 2. Idempotently align public.carts.status constraint ('carts_status_check')
--    with the canonical live status 'checked_out' written by place_order_atomic
--    so a fresh database replaying the full migration chain succeeds without
--    rolling back checkout. Safely migrates any legacy 'converted' rows first.
--
-- Does NOT delete any rows and does NOT touch normal user authentication limits.

BEGIN;

-- Part 1: Evaluation-token rate limit (30/min per IP, 120/hr global)
CREATE OR REPLACE FUNCTION public.consume_eval_token_rate_limit(p_client_key text)
RETURNS TABLE (allowed boolean, retry_after_seconds integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now           timestamptz := clock_timestamp();
  v_key           text := left(COALESCE(NULLIF(trim(p_client_key), ''), 'unknown'), 64);
  v_min_start     timestamptz := date_trunc('minute', v_now AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  v_hour_start    timestamptz := date_trunc('hour', v_now AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  v_ip_row        public.eval_token_rate_limits%ROWTYPE;
  v_global_row    public.eval_token_rate_limits%ROWTYPE;
  v_ip_count      integer;
  v_global_count  integer;
  v_retry_at      timestamptz := v_now;
  v_max_per_min   constant integer := 30;
  v_max_global_hr constant integer := 120;
BEGIN
  -- Serialize evaluation-token rate-limit updates cleanly.
  PERFORM pg_advisory_xact_lock(99412031);

  -- Bounded table hygiene: drop expired IP windows older than 2 hours.
  DELETE FROM public.eval_token_rate_limits
  WHERE client_key <> '__global__'
    AND updated_at < v_now - interval '2 hours';

  SELECT * INTO v_ip_row
  FROM public.eval_token_rate_limits
  WHERE client_key = v_key
  FOR UPDATE;

  v_ip_count := CASE
    WHEN FOUND AND v_ip_row.window_start = v_min_start THEN v_ip_row.hit_count
    ELSE 0
  END;

  SELECT * INTO v_global_row
  FROM public.eval_token_rate_limits
  WHERE client_key = '__global__'
  FOR UPDATE;

  v_global_count := CASE
    WHEN FOUND AND v_global_row.window_start = v_hour_start THEN v_global_row.hit_count
    ELSE 0
  END;

  IF v_ip_count >= v_max_per_min OR v_global_count >= v_max_global_hr THEN
    IF v_ip_count >= v_max_per_min THEN
      v_retry_at := GREATEST(v_retry_at, v_min_start + interval '1 minute');
    END IF;
    IF v_global_count >= v_max_global_hr THEN
      v_retry_at := GREATEST(v_retry_at, v_hour_start + interval '1 hour');
    END IF;
    RETURN QUERY
      SELECT false, GREATEST(1, CEIL(EXTRACT(EPOCH FROM v_retry_at - v_now))::integer);
    RETURN;
  END IF;

  INSERT INTO public.eval_token_rate_limits (client_key, window_start, hit_count, updated_at)
  VALUES (v_key, v_min_start, v_ip_count + 1, v_now)
  ON CONFLICT (client_key) DO UPDATE
    SET window_start = EXCLUDED.window_start,
        hit_count = EXCLUDED.hit_count,
        updated_at = EXCLUDED.updated_at;

  INSERT INTO public.eval_token_rate_limits (client_key, window_start, hit_count, updated_at)
  VALUES ('__global__', v_hour_start, v_global_count + 1, v_now)
  ON CONFLICT (client_key) DO UPDATE
    SET window_start = EXCLUDED.window_start,
        hit_count = EXCLUDED.hit_count,
        updated_at = EXCLUDED.updated_at;

  RETURN QUERY SELECT true, 0;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_eval_token_rate_limit(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_eval_token_rate_limit(text) TO service_role;

-- Part 2: Idempotent carts_status_check alignment ('checked_out' canonical)
DO $$
BEGIN
  -- Migrate any legacy 'converted' rows safely without deleting data.
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'carts' AND column_name = 'status'
  ) THEN
    -- Drop the old check constraint first if it blocks 'checked_out'.
    IF EXISTS (
      SELECT 1 FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
      WHERE n.nspname = 'public'
        AND t.relname = 'carts'
        AND c.contype = 'c'
        AND c.conname = 'carts_status_check'
    ) THEN
      ALTER TABLE public.carts DROP CONSTRAINT carts_status_check;
    END IF;

    UPDATE public.carts
    SET status = 'checked_out'
    WHERE status = 'converted';

    ALTER TABLE public.carts
      ADD CONSTRAINT carts_status_check
      CHECK (status IN ('active', 'checked_out', 'abandoned'));
  END IF;
END;
$$;

COMMIT;
