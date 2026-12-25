-- Additive migration for Twiggy Genie Round 2 completion.
-- DO NOT EXECUTE without explicit review and confirmation that the base schema
-- and earlier migrations (20261223101500, 20261224181500, 20261224181600,
-- 20261224200000, 20261225000000) have already been applied.
--
-- Changes:
--   1. Extends profiles.diet check constraint to allow 'eggetarian'.
--   2. Updates replace_cart_atomic and add_to_cart_atomic to enforce 'eggetarian'
--      (allows veg + egg, rejects nonveg/meat/seafood) while preserving all
--      hardening from 20261225000000.
--   3. Adds persistent IP-keyed rate limiting for POST /api/eval/token
--      (stores SHA-256 prefix only; 10/min per IP hash, 60/hr global).
--   4. Adds group_orders and group_order_items tables for owner-approved shared
--      group carts (RLS enabled, service_role only).

-- 1. Extend profiles.diet check constraint safely (only single-column checks on `diet`).
DO $$
DECLARE
  v_conname text;
BEGIN
  FOR v_conname IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = c.conkey[1]
    WHERE n.nspname = 'public'
      AND t.relname = 'profiles'
      AND c.contype = 'c'
      AND array_length(c.conkey, 1) = 1
      AND a.attname = 'diet'
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', v_conname);
  END LOOP;

  ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_diet_check
    CHECK (diet IN ('any', 'veg', 'eggetarian', 'nonveg', 'jain'));
END $$;

-- 2a. replace_cart_atomic with eggetarian support + full hardening.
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

  IF v_diet = 'eggetarian' AND v_dish.veg_type NOT IN ('veg', 'egg') THEN
    RAISE EXCEPTION 'DIET_VIOLATION: Dish "%" does not satisfy the eggetarian restriction.', v_dish.name;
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

-- 2b. add_to_cart_atomic with eggetarian support + full hardening.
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

  IF v_diet = 'eggetarian' AND v_dish.veg_type NOT IN ('veg', 'egg') THEN
    RAISE EXCEPTION 'DIET_VIOLATION: Dish "%" does not satisfy the eggetarian restriction.', v_dish.name;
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

REVOKE ALL ON FUNCTION public.replace_cart_atomic(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_cart_atomic(uuid, text, integer) TO service_role;

REVOKE ALL ON FUNCTION public.add_to_cart_atomic(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_to_cart_atomic(uuid, text, integer) TO service_role;

-- 3. Persistent cross-instance rate limiter for POST /api/eval/token.
CREATE TABLE IF NOT EXISTS public.eval_token_rate_limits (
  client_key   text PRIMARY KEY,
  window_start timestamptz NOT NULL,
  hit_count    integer NOT NULL DEFAULT 0 CHECK (hit_count >= 0),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.eval_token_rate_limits ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.eval_token_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.eval_token_rate_limits TO service_role;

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

  IF v_ip_count >= 10 OR v_global_count >= 60 THEN
    IF v_ip_count >= 10 THEN
      v_retry_at := GREATEST(v_retry_at, v_min_start + interval '1 minute');
    END IF;
    IF v_global_count >= 60 THEN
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

-- 4. Shared group orders (Bonus C) — strictly service_role + application ownership checks.
CREATE TABLE IF NOT EXISTS public.group_orders (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  restaurant_id text NOT NULL REFERENCES public.restaurants(id),
  title         text NOT NULL,
  share_code    text NOT NULL UNIQUE,
  status        text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'SUBMITTED', 'CANCELLED')),
  submitted_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.group_order_items (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_order_id   uuid NOT NULL REFERENCES public.group_orders(id) ON DELETE CASCADE,
  participant_id   uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  participant_name text NOT NULL,
  dish_id          text NOT NULL REFERENCES public.dishes(id),
  dish_name        text NOT NULL,
  veg_type         text NOT NULL,
  jain_friendly    boolean NOT NULL DEFAULT false,
  allergens        text[] NOT NULL DEFAULT ARRAY[]::text[],
  quantity         integer NOT NULL CHECK (quantity BETWEEN 1 AND 50),
  unit_price       numeric(10, 2) NOT NULL CHECK (unit_price > 0),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.group_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_order_items ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.group_orders FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.group_orders TO service_role;

REVOKE ALL ON TABLE public.group_order_items FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.group_order_items TO service_role;

CREATE INDEX IF NOT EXISTS idx_group_orders_owner ON public.group_orders (owner_id);
CREATE INDEX IF NOT EXISTS idx_group_order_items_group ON public.group_order_items (group_order_id);
