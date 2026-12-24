-- Explicit human-approval enforcement for direct MCP order cancellation.
-- Additive migration: preserves existing orders, cancel_order_atomic, and
-- cookie-authenticated web UI cancellation behavior.

CREATE TABLE IF NOT EXISTS public.order_cancellation_approvals (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_id    uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  reason      text,
  approved_at timestamptz,
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS with no public/anon/authenticated policies (service_role only).
ALTER TABLE public.order_cancellation_approvals ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.order_cancellation_approvals FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.order_cancellation_approvals TO service_role;

CREATE INDEX IF NOT EXISTS idx_order_cancel_approvals_active
  ON public.order_cancellation_approvals (user_id, order_id)
  WHERE consumed_at IS NULL;

-- Creates a short-lived (5 min), single-use human-approved cancellation token
-- strictly for the authenticated order owner. Intended to be called ONLY from
-- the cookie-authenticated human approval web API route.
CREATE OR REPLACE FUNCTION public.approve_order_cancellation(
  p_user_id  uuid,
  p_order_id uuid,
  p_reason   text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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

  -- Lock order row to validate ownership and cancellable status atomically.
  SELECT id, user_id, status
    INTO v_order
  FROM public.orders
  WHERE id = p_order_id
    AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND';
  END IF;

  IF upper(COALESCE(v_order.status, '')) IN ('OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED') THEN
    RAISE EXCEPTION 'ORDER_NOT_CANCELLABLE';
  END IF;

  -- Expire any previous unconsumed approvals for this user/order pair.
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

-- Atomically validates an explicit human approval token (ownership, order match,
-- approved_at, unexpired, unconsumed single-use), executes cancel_order_atomic,
-- and marks the approval consumed in the same transaction.
CREATE OR REPLACE FUNCTION public.cancel_order_with_approval_atomic(
  p_user_id     uuid,
  p_order_id    uuid,
  p_approval_id uuid,
  p_reason      text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_approval record;
  v_status   text;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED';
  END IF;

  IF p_approval_id IS NULL THEN
    RAISE EXCEPTION 'USER_APPROVAL_REQUIRED';
  END IF;

  SELECT id, user_id, order_id, approved_at, expires_at, consumed_at
    INTO v_approval
  FROM public.order_cancellation_approvals
  WHERE id = p_approval_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'APPROVAL_NOT_FOUND';
  END IF;

  IF v_approval.user_id IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'APPROVAL_NOT_FOUND';
  END IF;

  IF v_approval.order_id IS DISTINCT FROM p_order_id THEN
    RAISE EXCEPTION 'APPROVAL_ORDER_MISMATCH';
  END IF;

  IF v_approval.approved_at IS NULL THEN
    RAISE EXCEPTION 'USER_APPROVAL_REQUIRED';
  END IF;

  IF v_approval.consumed_at IS NOT NULL THEN
    RAISE EXCEPTION 'APPROVAL_ALREADY_USED';
  END IF;

  IF v_approval.expires_at <= now() THEN
    RAISE EXCEPTION 'APPROVAL_EXPIRED';
  END IF;

  -- Perform cancellation inside the same transaction; any exception rolls back
  -- so the approval token is never consumed unless cancellation succeeds.
  v_status := public.cancel_order_atomic(p_user_id, p_order_id);

  UPDATE public.order_cancellation_approvals
     SET consumed_at = now(),
         reason = COALESCE(left(NULLIF(trim(COALESCE(p_reason, '')), ''), 250), reason)
   WHERE id = v_approval.id;

  RETURN v_status;
END;
$$;

REVOKE ALL ON FUNCTION public.approve_order_cancellation(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_order_cancellation(uuid, uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.cancel_order_with_approval_atomic(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_order_with_approval_atomic(uuid, uuid, uuid, text) TO service_role;
