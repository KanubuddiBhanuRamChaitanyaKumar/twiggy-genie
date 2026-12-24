-- Atomic restaurant cart replacement for Twiggy Genie.
-- Reuses the existing active carts row (preserving order_confirmations.cart_id
-- and historical order relationships), enforces exact profile diet/Jain/allergen
-- validation inside the transaction, and expires unconsumed confirmations tied
-- to the replaced cart so stale snapshots cannot be placed.

CREATE OR REPLACE FUNCTION public.replace_cart_atomic(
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

  -- Serialize cart mutations per user to prevent duplicate active carts
  -- or interleaved replacement updates.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  -- 1. Validate target dish from authoritative database record.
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

  -- 2. Validate target restaurant existence and open status.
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

  -- 3. Enforce exact existing diet, Jain, and allergen safety rules.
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

  -- 4. Lock the user's active cart (never touches checked_out carts).
  SELECT id, user_id, restaurant_id, status
    INTO v_cart
  FROM public.carts
  WHERE user_id = p_user_id
    AND status = 'active'
  ORDER BY updated_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    -- Expire any outstanding unconsumed confirmations tied to this cart.
    -- Consumed confirmations and historical order records are preserved.
    UPDATE public.order_confirmations
       SET expires_at = now() - interval '1 second'
     WHERE cart_id = v_cart.id
       AND user_id = p_user_id
       AND consumed_at IS NULL
       AND expires_at > now();

    -- Replace items and rebind parent cart row in place (never delete carts).
    DELETE FROM public.cart_items
    WHERE cart_id = v_cart.id;

    UPDATE public.carts
       SET restaurant_id = v_restaurant.id,
           updated_at = now()
     WHERE id = v_cart.id
       AND user_id = p_user_id
       AND status = 'active';
  ELSE
    -- Respect unique partial index one_active_cart_per_user.
    INSERT INTO public.carts (user_id, restaurant_id, status, created_at, updated_at)
    VALUES (p_user_id, v_restaurant.id, 'active', now(), now())
    RETURNING id, user_id, restaurant_id, status
    INTO v_cart;
  END IF;

  -- 5. Insert target dish using authoritative database price.
  INSERT INTO public.cart_items (cart_id, dish_id, quantity, unit_price, created_at, updated_at)
  VALUES (v_cart.id, v_dish.id, p_quantity, v_dish.price, now(), now())
  RETURNING id, cart_id, dish_id, quantity, unit_price
  INTO v_inserted_item;

  v_line_total := round((v_inserted_item.unit_price * v_inserted_item.quantity)::numeric, 2);

  -- 6. Return complete authoritative cart matching CartResult.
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

-- Restrict execution strictly to server-side service_role.
REVOKE ALL ON FUNCTION public.replace_cart_atomic(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_cart_atomic(uuid, text, integer) TO service_role;
