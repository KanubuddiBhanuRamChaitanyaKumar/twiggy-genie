-- Atomic add_to_cart RPC for Twiggy Genie.
-- Serializes concurrent cart mutations per user using the same advisory lock
-- key as replace_cart_atomic so simultaneous adds of the same dish cannot lose
-- quantity updates or exceed the maximum quantity limit of 50.

CREATE OR REPLACE FUNCTION public.add_to_cart_atomic(
  p_user_id  uuid,
  p_dish_id  text,
  p_quantity integer DEFAULT 1
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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

  -- Serialize all cart mutations for this user (shared lock key with replace_cart_atomic).
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  -- 1. Validate authoritative dish record.
  SELECT id, restaurant_id, name, veg_type, jain_friendly, allergens, price
    INTO v_dish
  FROM public.dishes
  WHERE id = p_dish_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DISH_NOT_FOUND';
  END IF;

  IF v_dish.price IS NULL THEN
    RAISE EXCEPTION 'INVALID_DISH_PRICE';
  END IF;

  -- 2. Validate restaurant existence and open status.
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

  -- 3. Enforce profile diet, Jain, and allergen restrictions.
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

  -- 4. Lock or create active cart (empty carts rebind safely; non-empty mismatch rejects).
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
  ELSE
    INSERT INTO public.carts (user_id, restaurant_id, status, created_at, updated_at)
    VALUES (p_user_id, v_restaurant.id, 'active', now(), now())
    RETURNING id, user_id, restaurant_id, status
    INTO v_cart;
  END IF;

  -- 5. Lock existing item row (if present) and compute atomic quantity update.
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

  -- 6. Build and return authoritative CartResult JSON.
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

REVOKE ALL ON FUNCTION public.add_to_cart_atomic(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_to_cart_atomic(uuid, text, integer) TO service_role;
