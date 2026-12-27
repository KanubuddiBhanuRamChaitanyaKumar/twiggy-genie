-- Forward-only P0 fix: restore live carts.status value 'checked_out' in place_order_atomic.
--
-- Root cause:
--   Live public.carts enforces carts_status_check:
--     CHECK (status IN ('active', 'checked_out', 'abandoned'))
--   Migration 20261227000000_stale_confirmation_and_city_guard.sql mistakenly updated
--   carts.status to 'converted' (matching the unapplied baseline draft), causing
--   PostgreSQL error 23514 on every order placement.
--
-- Fix:
--   Replace only the final cart status literal ('converted' -> 'checked_out') while
--   preserving every security guarantee from 20261227000000 unchanged.

CREATE OR REPLACE FUNCTION public.place_order_atomic(
  p_user_id         uuid,
  p_confirmation_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_conf              record;
  v_cart              record;
  v_rest              record;
  v_profile           record;
  v_order_id          uuid;
  v_item              jsonb;
  v_dish              record;
  v_diet              text;
  v_conflicts         text[];
  v_expected_sig      text;
  v_live_sig          text;
  v_item_count        integer;
  v_calc_subtotal     numeric := 0;
  v_delivery_fee      numeric;
  v_addr_city         text;
  v_snapshot_rest_id  text;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED';
  END IF;

  IF p_confirmation_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_CONFIRMATION_ID';
  END IF;

  -- Consistent lock ordering across all cart mutations, approval, and placement:
  -- advisory lock -> order_confirmations -> carts -> cart_items.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  SELECT * INTO v_conf
  FROM public.order_confirmations
  WHERE id = p_confirmation_id
    AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CONFIRMATION_NOT_FOUND';
  END IF;

  IF v_conf.consumed_at IS NOT NULL THEN
    RAISE EXCEPTION 'CONFIRMATION_ALREADY_USED';
  END IF;

  IF v_conf.expires_at <= now() THEN
    RAISE EXCEPTION 'CONFIRMATION_EXPIRED';
  END IF;

  IF v_conf.approved_at IS NULL THEN
    RAISE EXCEPTION 'USER_APPROVAL_REQUIRED';
  END IF;

  SELECT * INTO v_cart
  FROM public.carts
  WHERE id = v_conf.cart_id
    AND user_id = p_user_id
    AND status = 'active'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CART_IS_EMPTY';
  END IF;

  v_snapshot_rest_id := v_conf.snapshot->>'restaurant_id';
  IF v_snapshot_rest_id IS NULL OR v_cart.restaurant_id IS DISTINCT FROM v_snapshot_rest_id THEN
    RAISE EXCEPTION 'CONFIRMATION_EXPIRED';
  END IF;

  -- Lock all live cart items and verify exact canonical match to the snapshot.
  PERFORM 1
  FROM public.cart_items
  WHERE cart_id = v_cart.id
  FOR UPDATE;

  SELECT count(*)::integer
    INTO v_item_count
  FROM jsonb_array_elements(COALESCE(v_conf.snapshot->'items', '[]'::jsonb));

  IF v_item_count = 0 THEN
    RAISE EXCEPTION 'CART_IS_EMPTY';
  END IF;

  SELECT COALESCE(
    string_agg(
      (i->>'dishId') || ':' || (i->>'quantity')::integer::text || ':' || round((i->>'unitPrice')::numeric, 2)::text,
      '|' ORDER BY (i->>'dishId'), (i->>'quantity')::integer, round((i->>'unitPrice')::numeric, 2)
    ),
    ''
  )
    INTO v_expected_sig
  FROM jsonb_array_elements(COALESCE(v_conf.snapshot->'items', '[]'::jsonb)) AS i;

  SELECT COALESCE(
    string_agg(
      ci.dish_id || ':' || ci.quantity::text || ':' || round(ci.unit_price::numeric, 2)::text,
      '|' ORDER BY ci.dish_id, ci.quantity, round(ci.unit_price::numeric, 2)
    ),
    ''
  )
    INTO v_live_sig
  FROM public.cart_items ci
  WHERE ci.cart_id = v_cart.id;

  IF v_expected_sig = '' OR v_expected_sig IS DISTINCT FROM v_live_sig THEN
    RAISE EXCEPTION 'CONFIRMATION_EXPIRED';
  END IF;

  SELECT id, city, is_open
    INTO v_rest
  FROM public.restaurants
  WHERE id = v_snapshot_rest_id;

  IF NOT FOUND OR NOT COALESCE(v_rest.is_open, false) THEN
    RAISE EXCEPTION 'RESTAURANT_CLOSED';
  END IF;

  -- Revalidate delivery city compatibility inside the placement transaction.
  v_addr_city := NULLIF(trim(COALESCE(v_conf.snapshot->'delivery_address'->>'city', '')), '');
  IF v_addr_city IS NOT NULL
     AND NULLIF(trim(COALESCE(v_rest.city, '')), '') IS NOT NULL
     AND lower(trim(v_rest.city)) <> lower(v_addr_city) THEN
    RAISE EXCEPTION 'DELIVERY_CITY_MISMATCH';
  END IF;

  SELECT diet, allergens
    INTO v_profile
  FROM public.profiles
  WHERE id = p_user_id;

  v_diet := COALESCE(v_profile.diet, 'any');

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_conf.snapshot->'items')
  LOOP
    SELECT id, restaurant_id, name, veg_type, jain_friendly, allergens, price
      INTO v_dish
    FROM public.dishes
    WHERE id = v_item->>'dishId';

    IF NOT FOUND OR v_dish.price IS NULL OR v_dish.price <= 0 THEN
      RAISE EXCEPTION 'INVALID_DISH_PRICE';
    END IF;

    IF v_dish.restaurant_id IS DISTINCT FROM v_rest.id THEN
      RAISE EXCEPTION 'CONFIRMATION_EXPIRED';
    END IF;

    IF round(v_dish.price::numeric, 2) <> round((v_item->>'unitPrice')::numeric, 2) THEN
      RAISE EXCEPTION 'PRICE_CHANGED';
    END IF;

    IF (v_item->>'quantity')::integer < 1 OR (v_item->>'quantity')::integer > 50 THEN
      RAISE EXCEPTION 'CONFIRMATION_EXPIRED';
    END IF;

    IF v_diet = 'veg' AND v_dish.veg_type IS DISTINCT FROM 'veg' THEN
      RAISE EXCEPTION 'DIET_VIOLATION';
    END IF;

    IF v_diet = 'eggetarian' AND v_dish.veg_type NOT IN ('veg', 'egg') THEN
      RAISE EXCEPTION 'DIET_VIOLATION';
    END IF;

    IF v_diet = 'jain' AND (
      v_dish.veg_type IS DISTINCT FROM 'veg'
      OR v_dish.jain_friendly IS DISTINCT FROM true
    ) THEN
      RAISE EXCEPTION 'JAIN_DIET_VIOLATION';
    END IF;

    SELECT COALESCE(array_agg(DISTINCT lower(d_alg)), ARRAY[]::text[])
      INTO v_conflicts
    FROM unnest(COALESCE(v_dish.allergens, ARRAY[]::text[])) AS d_alg
    WHERE lower(d_alg) IN (
      SELECT lower(p_alg)
      FROM unnest(COALESCE(v_profile.allergens, ARRAY[]::text[])) AS p_alg
    );

    IF COALESCE(array_length(v_conflicts, 1), 0) > 0 THEN
      RAISE EXCEPTION 'ALLERGEN_VIOLATION';
    END IF;

    v_calc_subtotal := v_calc_subtotal + round(v_dish.price::numeric * (v_item->>'quantity')::integer, 2);
  END LOOP;

  v_calc_subtotal := round(v_calc_subtotal, 2);
  v_delivery_fee := round(COALESCE((v_conf.snapshot->>'delivery_fee')::numeric, 0), 2);

  IF v_delivery_fee < 0
     OR round((v_conf.snapshot->>'subtotal')::numeric, 2) <> v_calc_subtotal
     OR round(v_conf.total_amount::numeric, 2) <> round(v_calc_subtotal + v_delivery_fee, 2) THEN
    RAISE EXCEPTION 'PRICE_CHANGED';
  END IF;

  INSERT INTO public.orders (
    user_id, restaurant_id, confirmation_id, status,
    subtotal, delivery_fee, total_amount,
    delivery_address, estimated_delivery
  )
  VALUES (
    p_user_id,
    v_rest.id,
    v_conf.id,
    'PLACED',
    v_calc_subtotal,
    v_delivery_fee,
    round(v_calc_subtotal + v_delivery_fee, 2),
    v_conf.snapshot->'delivery_address',
    (v_conf.snapshot->>'estimated_delivery')::timestamptz
  )
  RETURNING id INTO v_order_id;

  INSERT INTO public.order_items (order_id, dish_id, dish_name, quantity, unit_price)
  SELECT
    v_order_id,
    i->>'dishId',
    i->>'name',
    (i->>'quantity')::integer,
    round((i->>'unitPrice')::numeric, 2)
  FROM jsonb_array_elements(v_conf.snapshot->'items') AS i;

  INSERT INTO public.order_events (order_id, previous_status, new_status, event_source)
  VALUES (v_order_id, NULL, 'PLACED', 'order_service');

  UPDATE public.order_confirmations
     SET consumed_at = now()
   WHERE id = v_conf.id;

  UPDATE public.order_confirmations
     SET expires_at = now() - interval '1 second'
   WHERE cart_id = v_cart.id
     AND user_id = p_user_id
     AND id <> v_conf.id
     AND consumed_at IS NULL
     AND expires_at > now();

  DELETE FROM public.cart_items WHERE cart_id = v_cart.id;
  UPDATE public.carts SET status = 'checked_out', updated_at = now() WHERE id = v_cart.id;

  RETURN v_order_id;
END;
$$;

REVOKE ALL ON FUNCTION public.place_order_atomic(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_order_atomic(uuid, uuid) TO service_role;
