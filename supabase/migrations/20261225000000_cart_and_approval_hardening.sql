-- Additive hardening migration for Twiggy Genie cart and cancellation RPCs.
-- DO NOT EXECUTE without explicit review and confirmation that the base schema
-- and earlier migrations (20261223101500, 20261224181500, 20261224181600)
-- have already been provisioned.
--
-- Hardening applied:
--   1. Pins search_path = public, pg_temp on all SECURITY DEFINER functions.
--   2. Rejects zero/negative dish prices (price <= 0) alongside NULL.
--   3. Expires unconsumed order_confirmations on add_to_cart_atomic mutations
--      (matching replace_cart_atomic so stale previews cannot be placed).
--   4. Uses a strict status allowlist in approve_order_cancellation.
--   5. Aligns lock ordering (orders before order_cancellation_approvals) in
--      cancel_order_with_approval_atomic to prevent deadlocks with
--      approve_order_cancellation.

CREATE OR REPLACE FUNCTION public.replace_cart_atomic(
  p_user_id  uuid,
  p_dish_id  text,
  p_quantity integer DEFAULT 1
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dish          record;
  v_restaurant    record;
  v_profile       record;
  v_cart          record;
  v_inserted_item record;
  v_diet          text;
  v_conflicts     text[];
  v_line_total    numeric;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED';
  END IF;

  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 50 THEN
    RAISE EXCEPTION 'INVALID_QUANTITY';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  SELECT id, restaurant_id, name, veg_type, jain_friendly, allergens, price
    INTO v_dish
  FROM public.dishes
  WHERE id = p_dish_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DISH_NOT_FOUND';
  END IF;

  IF v_dish.price IS NULL OR v_dish.price <= 0 THEN
    RAISE EXCEPTION 'INVALID_DISH_PRICE';
  END IF;

  SELECT id, name, is_open
    INTO v_restaurant
  FROM public.restaurants
  WHERE id = v_dish.restaurant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'RESTAURANT_NOT_FOUND';
  END IF;

  IF NOT COALESCE(v_restaurant.is_open, false) THEN
    RAISE EXCEPTION 'RESTAURANT_CLOSED';
  END IF;

  IF v_dish.restaurant_id IS DISTINCT FROM v_restaurant.id THEN
    RAISE EXCEPTION 'DISH_NOT_IN_RESTAURANT';
  END IF;

  SELECT diet, allergens
    INTO v_profile
  FROM public.profiles
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PROFILE_NOT_FOUND';
  END IF;

  v_diet := COALESCE(v_profile.diet, 'any');

  IF v_diet = 'veg' AND v_dish.veg_type IS DISTINCT FROM 'veg' THEN
    RAISE EXCEPTION 'DIET_VIOLATION: Dish "%" does not satisfy the vegetarian restriction.', v_dish.name;
  END IF;

  IF v_diet = 'jain' AND (
    v_dish.veg_type IS DISTINCT FROM 'veg'
    OR v_dish.jain_friendly IS DISTINCT FROM true
  ) THEN
    RAISE EXCEPTION 'JAIN_DIET_VIOLATION: Dish "%" is not verified as Jain-friendly.', v_dish.name;
  END IF;

  SELECT COALESCE(array_agg(DISTINCT lower(d_alg)), ARRAY[]::text[])
    INTO v_conflicts
  FROM unnest(COALESCE(v_dish.allergens, ARRAY[]::text[])) AS d_alg
  WHERE lower(d_alg) IN (
    SELECT lower(p_alg)
    FROM unnest(COALESCE(v_profile.allergens, ARRAY[]::text[])) AS p_alg
  );

  IF COALESCE(array_length(v_conflicts, 1), 0) > 0 THEN
    RAISE EXCEPTION 'ALLERGEN_VIOLATION: Dish "%" contains restricted allergen(s): %.',
      v_dish.name,
      array_to_string(v_conflicts, ', ');
  END IF;

  SELECT id, user_id, restaurant_id, status
    INTO v_cart
  FROM public.carts
  WHERE user_id = p_user_id
    AND status = 'active'
  ORDER BY updated_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    UPDATE public.order_confirmations
       SET expires_at = now() - interval '1 second'
     WHERE cart_id = v_cart.id
       AND user_id = p_user_id
       AND consumed_at IS NULL
       AND expires_at > now();

    DELETE FROM public.cart_items
    WHERE cart_id = v_cart.id;

    UPDATE public.carts
       SET restaurant_id = v_restaurant.id,
           updated_at = now()
     WHERE id = v_cart.id
       AND user_id = p_user_id
       AND status = 'active';
  ELSE
    INSERT INTO public.carts (user_id, restaurant_id, status, created_at, updated_at)
    VALUES (p_user_id, v_restaurant.id, 'active', now(), now())
    RETURNING id, user_id, restaurant_id, status
    INTO v_cart;
  END IF;

  INSERT INTO public.cart_items (cart_id, dish_id, quantity, unit_price, created_at, updated_at)
  VALUES (v_cart.id, v_dish.id, p_quantity, v_dish.price, now(), now())
  RETURNING id, cart_id, dish_id, quantity, unit_price
  INTO v_inserted_item;

  v_line_total := round((v_inserted_item.unit_price * v_inserted_item.quantity)::numeric, 2);

  RETURN jsonb_build_object(
    'cartId', v_cart.id,
    'restaurantId', v_restaurant.id,
    'restaurantName', v_restaurant.name,
    'items', jsonb_build_array(
      jsonb_build_object(
        'id', v_inserted_item.id,
        'cart_id', v_inserted_item.cart_id,
        'dish_id', v_inserted_item.dish_id,
        'quantity', v_inserted_item.quantity,
        'unit_price', v_inserted_item.unit_price::float8,
        'name', v_dish.name,
        'veg_type', v_dish.veg_type,
        'allergens', to_jsonb(COALESCE(v_dish.allergens, ARRAY[]::text[])),
        'line_total', v_line_total::float8
      )
    ),
    'itemCount', v_inserted_item.quantity,
    'subtotal', v_line_total::float8
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.add_to_cart_atomic(
  p_user_id  uuid,
  p_dish_id  text,
  p_quantity integer DEFAULT 1
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dish          record;
  v_restaurant    record;
  v_profile       record;
  v_cart          record;
  v_existing_item record;
  v_diet          text;
  v_conflicts     text[];
  v_item_count    integer;
  v_new_qty       integer;
  v_items_json    jsonb;
  v_total_qty     integer;
  v_subtotal      numeric;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED';
  END IF;

  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 50 THEN
    RAISE EXCEPTION 'INVALID_QUANTITY';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  SELECT id, restaurant_id, name, veg_type, jain_friendly, allergens, price
    INTO v_dish
  FROM public.dishes
  WHERE id = p_dish_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DISH_NOT_FOUND';
  END IF;

  IF v_dish.price IS NULL OR v_dish.price <= 0 THEN
    RAISE EXCEPTION 'INVALID_DISH_PRICE';
  END IF;

  SELECT id, name, is_open
    INTO v_restaurant
  FROM public.restaurants
  WHERE id = v_dish.restaurant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'RESTAURANT_NOT_FOUND';
  END IF;

  IF NOT COALESCE(v_restaurant.is_open, false) THEN
    RAISE EXCEPTION 'RESTAURANT_CLOSED';
  END IF;

  SELECT diet, allergens
    INTO v_profile
  FROM public.profiles
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PROFILE_NOT_FOUND';
  END IF;

  v_diet := COALESCE(v_profile.diet, 'any');

  IF v_diet = 'veg' AND v_dish.veg_type IS DISTINCT FROM 'veg' THEN
    RAISE EXCEPTION 'DIET_VIOLATION: Dish "%" does not satisfy the vegetarian restriction.', v_dish.name;
  END IF;

  IF v_diet = 'jain' AND (
    v_dish.veg_type IS DISTINCT FROM 'veg'
    OR v_dish.jain_friendly IS DISTINCT FROM true
  ) THEN
    RAISE EXCEPTION 'JAIN_DIET_VIOLATION: Dish "%" is not verified as Jain-friendly.', v_dish.name;
  END IF;

  SELECT COALESCE(array_agg(DISTINCT lower(d_alg)), ARRAY[]::text[])
    INTO v_conflicts
  FROM unnest(COALESCE(v_dish.allergens, ARRAY[]::text[])) AS d_alg
  WHERE lower(d_alg) IN (
    SELECT lower(p_alg)
    FROM unnest(COALESCE(v_profile.allergens, ARRAY[]::text[])) AS p_alg
  );

  IF COALESCE(array_length(v_conflicts, 1), 0) > 0 THEN
    RAISE EXCEPTION 'ALLERGEN_VIOLATION: Dish "%" contains restricted allergen(s): %.',
      v_dish.name,
      array_to_string(v_conflicts, ', ');
  END IF;

  SELECT id, user_id, restaurant_id, status
    INTO v_cart
  FROM public.carts
  WHERE user_id = p_user_id
    AND status = 'active'
  ORDER BY updated_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    IF v_cart.restaurant_id IS DISTINCT FROM v_restaurant.id THEN
      SELECT count(*)::integer
        INTO v_item_count
      FROM public.cart_items
      WHERE cart_id = v_cart.id;

      IF v_item_count > 0 THEN
        RAISE EXCEPTION 'CART_RESTAURANT_MISMATCH: Your cart already contains items from another restaurant. Clear or complete that cart first.';
      END IF;

      UPDATE public.carts
         SET restaurant_id = v_restaurant.id,
             updated_at = now()
       WHERE id = v_cart.id
         AND user_id = p_user_id
         AND status = 'active';
    END IF;

    -- Expire unconsumed confirmations tied to this cart because cart contents changed.
    UPDATE public.order_confirmations
       SET expires_at = now() - interval '1 second'
     WHERE cart_id = v_cart.id
       AND user_id = p_user_id
       AND consumed_at IS NULL
       AND expires_at > now();
  ELSE
    INSERT INTO public.carts (user_id, restaurant_id, status, created_at, updated_at)
    VALUES (p_user_id, v_restaurant.id, 'active', now(), now())
    RETURNING id, user_id, restaurant_id, status
    INTO v_cart;
  END IF;

  SELECT id, quantity
    INTO v_existing_item
  FROM public.cart_items
  WHERE cart_id = v_cart.id
    AND dish_id = v_dish.id
  FOR UPDATE;

  IF FOUND THEN
    v_new_qty := v_existing_item.quantity + p_quantity;

    IF v_new_qty > 50 THEN
      RAISE EXCEPTION 'MAXIMUM_QUANTITY_EXCEEDED';
    END IF;

    UPDATE public.cart_items
       SET quantity = v_new_qty,
           unit_price = v_dish.price,
           updated_at = now()
     WHERE id = v_existing_item.id
       AND cart_id = v_cart.id;
  ELSE
    INSERT INTO public.cart_items (cart_id, dish_id, quantity, unit_price, created_at, updated_at)
    VALUES (v_cart.id, v_dish.id, p_quantity, v_dish.price, now(), now());
  END IF;

  UPDATE public.carts
     SET updated_at = now()
   WHERE id = v_cart.id
     AND user_id = p_user_id;

  SELECT
    COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', ci.id,
          'cart_id', ci.cart_id,
          'dish_id', ci.dish_id,
          'quantity', ci.quantity,
          'unit_price', ci.unit_price::float8,
          'name', COALESCE(d.name, 'Unknown dish'),
          'veg_type', COALESCE(d.veg_type, 'unknown'),
          'allergens', to_jsonb(COALESCE(d.allergens, ARRAY[]::text[])),
          'line_total', round((ci.unit_price * ci.quantity)::numeric, 2)::float8
        )
        ORDER BY ci.created_at ASC, ci.id ASC
      ),
      '[]'::jsonb
    ),
    COALESCE(sum(ci.quantity), 0)::integer,
    COALESCE(round(sum(ci.unit_price * ci.quantity)::numeric, 2), 0)::numeric
    INTO v_items_json, v_total_qty, v_subtotal
  FROM public.cart_items ci
  LEFT JOIN public.dishes d ON d.id = ci.dish_id
  WHERE ci.cart_id = v_cart.id;

  RETURN jsonb_build_object(
    'cartId', v_cart.id,
    'restaurantId', v_restaurant.id,
    'restaurantName', v_restaurant.name,
    'items', v_items_json,
    'itemCount', v_total_qty,
    'subtotal', v_subtotal::float8
  );
END;
$$;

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
  IF upper(COALESCE(v_order.status, '')) NOT IN ('PLACED', 'CONFIRMED', 'PREPARING') THEN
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

CREATE OR REPLACE FUNCTION public.cancel_order_with_approval_atomic(
  p_user_id     uuid,
  p_order_id    uuid,
  p_approval_id uuid,
  p_reason      text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order    record;
  v_approval record;
  v_status   text;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED';
  END IF;

  IF p_approval_id IS NULL THEN
    RAISE EXCEPTION 'USER_APPROVAL_REQUIRED';
  END IF;

  IF p_order_id IS NULL THEN
    RAISE EXCEPTION 'ORDER_ID_REQUIRED';
  END IF;

  -- Lock order row first to match approve_order_cancellation lock ordering
  -- and prevent deadlocks under concurrent approval/cancellation requests.
  SELECT id
    INTO v_order
  FROM public.orders
  WHERE id = p_order_id
    AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND';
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

  v_status := public.cancel_order_atomic(p_user_id, p_order_id);

  UPDATE public.order_cancellation_approvals
     SET consumed_at = now(),
         reason = COALESCE(left(NULLIF(trim(COALESCE(p_reason, '')), ''), 250), reason)
   WHERE id = v_approval.id;

  RETURN v_status;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_cart_atomic(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_cart_atomic(uuid, text, integer) TO service_role;

REVOKE ALL ON FUNCTION public.add_to_cart_atomic(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_to_cart_atomic(uuid, text, integer) TO service_role;

REVOKE ALL ON FUNCTION public.approve_order_cancellation(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_order_cancellation(uuid, uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.cancel_order_with_approval_atomic(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_order_with_approval_atomic(uuid, uuid, uuid, text) TO service_role;
