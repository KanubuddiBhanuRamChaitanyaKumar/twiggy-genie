-- Persistent, per-user rate limiting for the server-side Genie API route.
-- The counter row is only reachable through the service-role RPC below.

CREATE TABLE IF NOT EXISTS public.genie_rate_limits (
  user_id             uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  minute_window_start timestamptz NOT NULL,
  minute_count        smallint NOT NULL DEFAULT 0 CHECK (minute_count BETWEEN 0 AND 10),
  hour_window_start   timestamptz NOT NULL,
  hour_count          smallint NOT NULL DEFAULT 0 CHECK (hour_count BETWEEN 0 AND 100),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- There are intentionally no client policies. The application uses the
-- server-only service-role client and the RPC below; authenticated users
-- cannot read, write, or invoke this limit directly.
ALTER TABLE public.genie_rate_limits ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.genie_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.genie_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_genie_rate_limit(p_user_id uuid)
RETURNS TABLE (allowed boolean, retry_after_seconds integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing             public.genie_rate_limits%ROWTYPE;
  v_now                  timestamptz := clock_timestamp();
  v_minute_window_start  timestamptz;
  v_hour_window_start    timestamptz;
  v_minute_count         integer;
  v_hour_count           integer;
  v_retry_at             timestamptz := v_now;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED';
  END IF;

  -- Use UTC-aligned fixed windows regardless of the database session timezone.
  v_minute_window_start := date_trunc('minute', v_now AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  v_hour_window_start := date_trunc('hour', v_now AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';

  -- This serializes all attempts for one user, including the no-row-yet case,
  -- so two first requests cannot create separate counters or exceed a limit.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 826451));

  SELECT *
    INTO v_existing
  FROM public.genie_rate_limits
  WHERE user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.genie_rate_limits (
      user_id,
      minute_window_start,
      minute_count,
      hour_window_start,
      hour_count,
      updated_at
    )
    VALUES (
      p_user_id,
      v_minute_window_start,
      1,
      v_hour_window_start,
      1,
      v_now
    );

    RETURN QUERY SELECT true, 0;
    RETURN;
  END IF;

  v_minute_count := CASE
    WHEN v_existing.minute_window_start = v_minute_window_start THEN v_existing.minute_count
    ELSE 0
  END;

  v_hour_count := CASE
    WHEN v_existing.hour_window_start = v_hour_window_start THEN v_existing.hour_count
    ELSE 0
  END;

  IF v_minute_count >= 10 OR v_hour_count >= 100 THEN
    -- If both limits are exhausted, the client must wait for the later reset.
    IF v_minute_count >= 10 THEN
      v_retry_at := GREATEST(v_retry_at, v_minute_window_start + interval '1 minute');
    END IF;

    IF v_hour_count >= 100 THEN
      v_retry_at := GREATEST(v_retry_at, v_hour_window_start + interval '1 hour');
    END IF;

    RETURN QUERY
    SELECT false, GREATEST(1, CEIL(EXTRACT(EPOCH FROM v_retry_at - v_now))::integer);
    RETURN;
  END IF;

  UPDATE public.genie_rate_limits
     SET minute_window_start = v_minute_window_start,
         minute_count = v_minute_count + 1,
         hour_window_start = v_hour_window_start,
         hour_count = v_hour_count + 1,
         updated_at = v_now
   WHERE user_id = p_user_id;

  RETURN QUERY SELECT true, 0;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_genie_rate_limit(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_genie_rate_limit(uuid) TO service_role;
