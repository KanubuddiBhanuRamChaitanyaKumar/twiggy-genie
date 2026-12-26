-- Reproducible baseline schema migration for Twiggy Genie.
-- Timestamp precedes the 6 incremental migrations (20261223101500..20261225120000)
-- so a brand-new Supabase/PostgreSQL project can be initialized cleanly from
-- `supabase/migrations/` alone, followed by `node scripts/import-dataset.mjs`.
--
-- Safe & idempotent: uses IF NOT EXISTS / CREATE OR REPLACE so re-running
-- against an already-provisioned database will NOT wipe or alter existing data.
-- DO NOT reset production databases.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Catalog tables
CREATE TABLE IF NOT EXISTS public.restaurants (
  id          text PRIMARY KEY,
  name        text NOT NULL,
  city        text NOT NULL,
  cuisine     text NOT NULL,
  description text NOT NULL DEFAULT '',
  latitude    double precision NOT NULL,
  longitude   double precision NOT NULL,
  rating      numeric(3, 2) NOT NULL DEFAULT 0,
  open_hours  text NOT NULL DEFAULT '',
  is_open     boolean NOT NULL DEFAULT true,
  price_band  integer NOT NULL DEFAULT 2 CHECK (price_band BETWEEN 1 AND 4),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.dishes (
  id            text PRIMARY KEY,
  restaurant_id text NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name          text NOT NULL,
  veg_type      text NOT NULL CHECK (veg_type IN ('veg', 'egg', 'nonveg')),
  jain_friendly boolean NOT NULL DEFAULT false,
  spice_level   integer NOT NULL DEFAULT 0 CHECK (spice_level BETWEEN 0 AND 5),
  allergens     text[] NOT NULL DEFAULT ARRAY[]::text[],
  price         numeric(10, 2) NOT NULL CHECK (price > 0),
  prep_minutes  integer NOT NULL DEFAULT 15 CHECK (prep_minutes >= 0),
  rating        numeric(3, 2) NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_restaurants_city ON public.restaurants (city);
CREATE INDEX IF NOT EXISTS idx_dishes_restaurant ON public.dishes (restaurant_id);

-- 2. User profiles & delivery addresses
CREATE TABLE IF NOT EXISTS public.profiles (
  id             uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name      text,
  phone          text,
  diet           text NOT NULL DEFAULT 'any'
    CHECK (diet IN ('any', 'veg', 'eggetarian', 'nonveg', 'jain')),
  allergens      text[] NOT NULL DEFAULT ARRAY[]::text[],
  default_budget numeric(10, 2),
  preferred_city text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.addresses (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label        text NOT NULL DEFAULT 'Home',
  address_line text NOT NULL,
  city         text NOT NULL,
  state        text NOT NULL,
  postal_code  text NOT NULL,
  latitude     double precision NOT NULL,
  longitude    double precision NOT NULL,
  is_default   boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_addresses_user ON public.addresses (user_id);

-- 3. Carts & items
CREATE TABLE IF NOT EXISTS public.carts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  restaurant_id text NOT NULL REFERENCES public.restaurants(id),
  status        text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'converted', 'abandoned')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_carts_one_active_per_user
  ON public.carts (user_id)
  WHERE status = 'active';

CREATE TABLE IF NOT EXISTS public.cart_items (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id    uuid NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE,
  dish_id    text NOT NULL REFERENCES public.dishes(id),
  quantity   integer NOT NULL CHECK (quantity BETWEEN 1 AND 50),
  unit_price numeric(10, 2) NOT NULL CHECK (unit_price > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cart_id, dish_id)
);

-- 4. Order confirmations, orders, items & audit events
CREATE TABLE IF NOT EXISTS public.order_confirmations (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  cart_id      uuid NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE,
  snapshot     jsonb NOT NULL,
  total_amount numeric(10, 2) NOT NULL CHECK (total_amount >= 0),
  expires_at   timestamptz NOT NULL,
  approved_at  timestamptz,
  consumed_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_confirmations_user
  ON public.order_confirmations (user_id, cart_id);

CREATE TABLE IF NOT EXISTS public.orders (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  restaurant_id      text NOT NULL REFERENCES public.restaurants(id),
  confirmation_id    uuid UNIQUE REFERENCES public.order_confirmations(id),
  status             text NOT NULL DEFAULT 'PLACED'
    CHECK (status IN ('PLACED', 'ACCEPTED', 'CONFIRMED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')),
  subtotal           numeric(10, 2) NOT NULL CHECK (subtotal >= 0),
  delivery_fee       numeric(10, 2) NOT NULL DEFAULT 30 CHECK (delivery_fee >= 0),
  total_amount       numeric(10, 2) NOT NULL CHECK (total_amount >= 0),
  delivery_address   jsonb NOT NULL,
  estimated_delivery timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_user ON public.orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_active_status ON public.orders (status, updated_at)
  WHERE status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY');

CREATE TABLE IF NOT EXISTS public.order_items (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id   uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  dish_id    text NOT NULL REFERENCES public.dishes(id),
  dish_name  text NOT NULL,
  quantity   integer NOT NULL CHECK (quantity BETWEEN 1 AND 50),
  unit_price numeric(10, 2) NOT NULL CHECK (unit_price > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_events (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id        uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  previous_status text,
  new_status      text NOT NULL,
  event_source    text NOT NULL DEFAULT 'system',
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_events_order ON public.order_events (order_id, created_at ASC);

-- 5. Auxiliary operational tables present in live schema
CREATE TABLE IF NOT EXISTS public.idempotency_keys (
  key         text PRIMARY KEY,
  user_id     uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  response    jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tool_audit_logs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  tool_name   text NOT NULL,
  metadata    jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- 6. Row Level Security (strict least-privilege; backend uses service_role)
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dishes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tool_audit_logs ENABLE ROW LEVEL SECURITY;

-- Public read access for catalog tables only
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'restaurants' AND policyname = 'restaurants_public_read'
  ) THEN
    CREATE POLICY restaurants_public_read ON public.restaurants FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'dishes' AND policyname = 'dishes_public_read'
  ) THEN
    CREATE POLICY dishes_public_read ON public.dishes FOR SELECT USING (true);
  END IF;
END $$;

-- 7. Automatic profile row creation trigger on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, diet, allergens)
  VALUES (
    NEW.id,
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), ''),
    'any',
    ARRAY[]::text[]
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'on_auth_user_created'
  ) THEN
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
  END IF;
END $$;

-- 8. Core order approval, placement, cancellation & lifecycle RPCs
CREATE OR REPLACE FUNCTION public.approve_order_confirmation(
  p_user_id         uuid,
  p_confirmation_id uuid
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_conf record;
  v_now  timestamptz := now();
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED';
  END IF;
  IF p_confirmation_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_CONFIRMATION_ID';
  END IF;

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
  IF v_conf.expires_at <= v_now THEN
    RAISE EXCEPTION 'CONFIRMATION_EXPIRED';
  END IF;

  UPDATE public.order_confirmations
     SET approved_at = v_now
   WHERE id = v_conf.id;

  RETURN v_now;
END;
$$;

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
  v_conf       record;
  v_cart       record;
  v_rest       record;
  v_profile    record;
  v_order_id   uuid;
  v_item       jsonb;
  v_dish       record;
  v_diet       text;
  v_conflicts  text[];
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED';
  END IF;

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

  SELECT id, is_open INTO v_rest
  FROM public.restaurants
  WHERE id = COALESCE(v_conf.snapshot->>'restaurant_id', v_cart.restaurant_id);

  IF NOT FOUND OR NOT COALESCE(v_rest.is_open, false) THEN
    RAISE EXCEPTION 'RESTAURANT_CLOSED';
  END IF;

  SELECT diet, allergens INTO v_profile
  FROM public.profiles
  WHERE id = p_user_id;

  v_diet := COALESCE(v_profile.diet, 'any');

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_conf.snapshot->'items')
  LOOP
    SELECT id, name, veg_type, jain_friendly, allergens, price INTO v_dish
    FROM public.dishes
    WHERE id = v_item->>'dishId';

    IF NOT FOUND OR v_dish.price IS NULL OR v_dish.price <= 0 THEN
      RAISE EXCEPTION 'INVALID_DISH_PRICE';
    END IF;
    IF v_dish.price <> (v_item->>'unitPrice')::numeric THEN
      RAISE EXCEPTION 'PRICE_CHANGED';
    END IF;
    IF v_diet = 'veg' AND v_dish.veg_type IS DISTINCT FROM 'veg' THEN
      RAISE EXCEPTION 'DIET_VIOLATION';
    END IF;
    IF v_diet = 'eggetarian' AND v_dish.veg_type NOT IN ('veg', 'egg') THEN
      RAISE EXCEPTION 'DIET_VIOLATION';
    END IF;
    IF v_diet = 'jain' AND (v_dish.veg_type IS DISTINCT FROM 'veg' OR v_dish.jain_friendly IS DISTINCT FROM true) THEN
      RAISE EXCEPTION 'JAIN_DIET_VIOLATION';
    END IF;

    SELECT COALESCE(array_agg(DISTINCT lower(d_alg)), ARRAY[]::text[]) INTO v_conflicts
    FROM unnest(COALESCE(v_dish.allergens, ARRAY[]::text[])) AS d_alg
    WHERE lower(d_alg) IN (
      SELECT lower(p_alg) FROM unnest(COALESCE(v_profile.allergens, ARRAY[]::text[])) AS p_alg
    );
    IF COALESCE(array_length(v_conflicts, 1), 0) > 0 THEN
      RAISE EXCEPTION 'ALLERGEN_VIOLATION';
    END IF;
  END LOOP;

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
    (v_conf.snapshot->>'subtotal')::numeric,
    (v_conf.snapshot->>'delivery_fee')::numeric,
    v_conf.total_amount,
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
    (i->>'unitPrice')::numeric
  FROM jsonb_array_elements(v_conf.snapshot->'items') AS i;

  INSERT INTO public.order_events (order_id, previous_status, new_status, event_source)
  VALUES (v_order_id, NULL, 'PLACED', 'order_service');

  UPDATE public.order_confirmations SET consumed_at = now() WHERE id = v_conf.id;
  DELETE FROM public.cart_items WHERE cart_id = v_cart.id;
  UPDATE public.carts SET status = 'converted', updated_at = now() WHERE id = v_cart.id;

  RETURN v_order_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_order_atomic(
  p_user_id  uuid,
  p_order_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order record;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED';
  END IF;

  SELECT id, status INTO v_order
  FROM public.orders
  WHERE id = p_order_id
    AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND';
  END IF;

  IF upper(COALESCE(v_order.status, '')) NOT IN ('PLACED', 'ACCEPTED', 'CONFIRMED', 'PREPARING') THEN
    RAISE EXCEPTION 'ORDER_NOT_CANCELLABLE';
  END IF;

  UPDATE public.orders
     SET status = 'CANCELLED', updated_at = now()
   WHERE id = v_order.id;

  INSERT INTO public.order_events (order_id, previous_status, new_status, event_source)
  VALUES (v_order.id, v_order.status, 'CANCELLED', 'order_service');

  RETURN 'CANCELLED';
END;
$$;

CREATE OR REPLACE FUNCTION public.advance_order_status_atomic(p_order_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order       record;
  v_next_status text;
BEGIN
  SELECT id, status INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND';
  END IF;

  v_next_status := CASE v_order.status
    WHEN 'PLACED' THEN 'ACCEPTED'
    WHEN 'ACCEPTED' THEN 'PREPARING'
    WHEN 'PREPARING' THEN 'OUT_FOR_DELIVERY'
    WHEN 'OUT_FOR_DELIVERY' THEN 'DELIVERED'
    ELSE NULL
  END;

  IF v_next_status IS NULL THEN
    RAISE EXCEPTION 'ORDER_CANNOT_ADVANCE_FROM_CURRENT_STATUS';
  END IF;

  UPDATE public.orders
     SET status = v_next_status,
         updated_at = now()
   WHERE id = v_order.id;

  INSERT INTO public.order_events (order_id, previous_status, new_status, event_source)
  VALUES (v_order.id, v_order.status, v_next_status, 'status_simulator');

  RETURN v_next_status;
END;
$$;

REVOKE ALL ON FUNCTION public.approve_order_confirmation(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_order_confirmation(uuid, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.place_order_atomic(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_order_atomic(uuid, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.cancel_order_atomic(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_order_atomic(uuid, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.advance_order_status_atomic(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advance_order_status_atomic(uuid) TO service_role;
