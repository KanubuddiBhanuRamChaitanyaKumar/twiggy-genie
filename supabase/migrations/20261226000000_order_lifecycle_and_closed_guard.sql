-- Additive hardening migration for M2 order lifecycle simulator & status alignment.
-- Apply in Supabase SQL Editor after 20261225120000_eggetarian_eval_ratelimit_and_groups.sql.
--
-- Changes:
--   1. Aligns approve_order_cancellation allowlist to include 'ACCEPTED'
--      (matches advance_order_status_atomic: PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED).
--   2. Adds advance_due_orders() SECURITY DEFINER SQL function using
--      FOR UPDATE SKIP LOCKED for safe duplicate-free cron/pg_cron execution.
--   3. Documents optional pg_cron schedule for background advancement independent of traffic.

CREATE OR REPLACE FUNCTION public.approve_order_cancellation(
  p_user_id  uuid,
  p_order_id uuid,
  p_reason   text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order       record;
  v_approval_id uuid;
  v_expires_at  timestamptz;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED';
  END IF;

  IF p_order_id IS NULL THEN
    RAISE EXCEPTION 'ORDER_ID_REQUIRED';
  END IF;

  SELECT id, user_id, status
    INTO v_order
  FROM public.orders
  WHERE id = p_order_id
    AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND';
  END IF;

  -- Strict allowlist: only pre-dispatch statuses may be approved for cancellation.
  IF upper(COALESCE(v_order.status, '')) NOT IN ('PLACED', 'ACCEPTED', 'CONFIRMED', 'PREPARING') THEN
    RAISE EXCEPTION 'ORDER_NOT_CANCELLABLE';
  END IF;

  UPDATE public.order_cancellation_approvals
     SET expires_at = now() - interval '1 second'
   WHERE user_id = p_user_id
     AND order_id = p_order_id
     AND consumed_at IS NULL
     AND expires_at > now();

  v_expires_at := now() + interval '5 minutes';

  INSERT INTO public.order_cancellation_approvals (
    user_id,
    order_id,
    reason,
    approved_at,
    expires_at,
    consumed_at,
    created_at
  )
  VALUES (
    p_user_id,
    p_order_id,
    left(NULLIF(trim(COALESCE(p_reason, '')), ''), 250),
    now(),
    v_expires_at,
    NULL,
    now()
  )
  RETURNING id INTO v_approval_id;

  RETURN jsonb_build_object(
    'approvalId', v_approval_id,
    'orderId', p_order_id,
    'expiresAt', v_expires_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.advance_due_orders(
  p_accepted_after_seconds         integer DEFAULT 30,
  p_preparing_after_seconds        integer DEFAULT 60,
  p_out_for_delivery_after_seconds integer DEFAULT 90,
  p_delivered_after_seconds        integer DEFAULT 90,
  p_limit                          integer DEFAULT 50
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row      record;
  v_advanced integer := 0;
BEGIN
  FOR v_row IN
    SELECT id, status, updated_at
    FROM public.orders
    WHERE status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY')
      AND (
        (status = 'PLACED'           AND updated_at <= now() - make_interval(secs => p_accepted_after_seconds))
        OR (status = 'ACCEPTED'      AND updated_at <= now() - make_interval(secs => p_preparing_after_seconds))
        OR (status = 'PREPARING'     AND updated_at <= now() - make_interval(secs => p_out_for_delivery_after_seconds))
        OR (status = 'OUT_FOR_DELIVERY' AND updated_at <= now() - make_interval(secs => p_delivered_after_seconds))
      )
    ORDER BY updated_at ASC
    LIMIT LEAST(GREATEST(p_limit, 1), 200)
    FOR UPDATE SKIP LOCKED
  LOOP
    PERFORM public.advance_order_status_atomic(v_row.id);
    v_advanced := v_advanced + 1;
  END LOOP;

  RETURN v_advanced;
END;
$$;

REVOKE ALL ON FUNCTION public.approve_order_cancellation(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_order_cancellation(uuid, uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.advance_due_orders(integer, integer, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advance_due_orders(integer, integer, integer, integer, integer) TO service_role;

-- Optional: Enable Supabase pg_cron in Dashboard -> Database -> Extensions, then run:
-- SELECT cron.schedule(
--   'twiggy-genie-order-simulator',
--   '* * * * *',
--   $$SELECT public.advance_due_orders(30, 60, 90, 90, 50);$$
-- );
