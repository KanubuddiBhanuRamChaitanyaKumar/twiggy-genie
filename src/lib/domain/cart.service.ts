
import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  addToCartSchema,
  updateCartItemSchema,
} from "@/lib/validation/schemas";

import { getDishById } from "@/lib/domain/menu.service";
import {
  getRestaurantById,
  type Restaurant,
} from "@/lib/domain/restaurant.service";
import {
  assertDishAllowed,
  type SafetyProfile,
} from "@/lib/domain/safety.service";

interface Cart {
  id: string;
  user_id: string;
  restaurant_id: string;
  status: string;
}

interface CartItem {
  id: string;
  cart_id: string;
  dish_id: string;
  quantity: number;
  unit_price: number;
}

interface CartViewItem extends CartItem {
  name: string;
  veg_type: string;
  allergens: string[];
  line_total: number;
}

export interface CartResult {
  cartId: string;
  restaurantId: string;
  restaurantName: string;
  items: CartViewItem[];
  itemCount: number;
  subtotal: number;
}

/**
 * Load the user's saved dietary profile.
 * The userId must come from verified server-side authentication.
 */
async function getUserSafetyProfile(
  userId: string
): Promise<SafetyProfile> {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("profiles")
    .select("diet, allergens, default_budget")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    throw new Error("PROFILE_LOOKUP_FAILED");
  }

  if (!data) {
    throw new Error("PROFILE_NOT_FOUND");
  }

  return {
    diet: data.diet,
    allergens: data.allergens ?? [],
    defaultBudget: data.default_budget,
  } as SafetyProfile;
}

/**
 * Get the latest active cart belonging to this user.
 */
async function getActiveCart(
  userId: string
): Promise<Cart | null> {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("carts")
    .select("id, user_id, restaurant_id, status")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error("CART_LOOKUP_FAILED");
  }

  return data as Cart | null;
}

/**
 * Create a new active cart for the given restaurant, or return the existing
 * cart after enforcing the single-restaurant constraint.
 */
async function getOrCreateCart(
  userId: string,
  restaurantId: string,
  existingCart?: Cart | null
): Promise<Cart> {
  const supabase = getSupabaseAdmin();

  const activeCart =
    existingCart !== undefined
      ? existingCart
      : await getActiveCart(userId);

  if (activeCart) {
    if (activeCart.restaurant_id !== restaurantId) {
      // Allow switching restaurants only when the active cart has zero items.
      // Never delete the parent cart row because schema FKs (e.g. from order
      // confirmations) cannot be assumed to cascade.
      const { count, error: countError } = await supabase
        .from("cart_items")
        .select("id", { count: "exact", head: true })
        .eq("cart_id", activeCart.id);

      if (countError) {
        throw new Error("CART_LOOKUP_FAILED");
      }

      if ((count ?? 0) > 0) {
        throw new Error(
          "CART_RESTAURANT_MISMATCH: Your cart already contains items from another restaurant. Clear or complete that cart first."
        );
      }

      // Reuse the empty active cart row so no duplicate active cart is created,
      // guarding against concurrent restaurant switches or status changes.
      const { data: reboundCart, error: rebindError } = await supabase
        .from("carts")
        .update({
          restaurant_id: restaurantId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", activeCart.id)
        .eq("user_id", userId)
        .eq("status", "active")
        .eq("restaurant_id", activeCart.restaurant_id)
        .select("id, user_id, restaurant_id, status")
        .maybeSingle();

      if (rebindError) {
        throw new Error("CART_UPDATE_FAILED");
      }

      if (reboundCart) {
        return reboundCart as Cart;
      }

      // A concurrent request modified or closed this cart; re-read once.
      const latestCart = await getActiveCart(userId);
      if (latestCart) {
        if (latestCart.restaurant_id !== restaurantId) {
          throw new Error(
            "CART_RESTAURANT_MISMATCH: Your cart already contains items from another restaurant. Clear or complete that cart first."
          );
        }
        return latestCart;
      }
      // Fall through to insert a fresh active cart if none exists anymore.
    } else {
      return activeCart;
    }
  }

  const { data, error } = await supabase
    .from("carts")
    .insert({
      user_id: userId,
      restaurant_id: restaurantId,
      status: "active",
    })
    .select("id, user_id, restaurant_id, status")
    .single();

  if (error) {
    throw new Error("ADD_TO_CART_FAILED");
  }

  return data as Cart;
}

/**
 * Load cart items and dish metadata using an already-fetched cart and
 * restaurant to avoid duplicate lookup queries.
 */
async function buildCartView(
  cart: Cart,
  restaurant: Restaurant
): Promise<CartResult> {
  const supabase = getSupabaseAdmin();

  const { data: cartItems, error } = await supabase
    .from("cart_items")
    .select("id, cart_id, dish_id, quantity, unit_price")
    .eq("cart_id", cart.id);

  if (error) {
    throw new Error("CART_LOOKUP_FAILED");
  }

  return formatCartResult(cart, restaurant, cartItems ?? []);
}

async function formatCartResult(
  cart: Cart,
  restaurant: Restaurant,
  items: CartItem[]
): Promise<CartResult> {
  const supabase = getSupabaseAdmin();
  const dishIds = items.map((item) => item.dish_id);

  let dishesById = new Map<
    string,
    { name: string; veg_type: string; allergens: string[] }
  >();

  if (dishIds.length > 0) {
    const { data: dishes, error: dishError } = await supabase
      .from("dishes")
      .select("id, name, veg_type, allergens")
      .in("id", dishIds);

    if (dishError) {
      throw new Error("CART_LOOKUP_FAILED");
    }

    dishesById = new Map(
      (dishes ?? []).map((dish) => [
        dish.id,
        {
          name: dish.name,
          veg_type: dish.veg_type,
          allergens: dish.allergens ?? [],
        },
      ])
    );
  }

  const resultItems: CartViewItem[] = items.map((item) => {
    const dish = dishesById.get(item.dish_id);

    return {
      ...item,
      unit_price: Number(item.unit_price),
      name: dish?.name ?? "Unknown dish",
      veg_type: dish?.veg_type ?? "unknown",
      allergens: dish?.allergens ?? [],
      line_total:
        Number(item.unit_price) * item.quantity,
    };
  });

  const subtotal = resultItems.reduce(
    (sum, item) => sum + item.line_total,
    0
  );

  return {
    cartId: cart.id,
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    items: resultItems,
    itemCount: resultItems.reduce(
      (sum, item) => sum + item.quantity,
      0
    ),
    subtotal: Number(subtotal.toFixed(2)),
  };
}

const KNOWN_ADD_TO_CART_ERROR_CODES = [
  "AUTHENTICATION_REQUIRED",
  "INVALID_QUANTITY",
  "DISH_NOT_FOUND",
  "INVALID_DISH_PRICE",
  "RESTAURANT_NOT_FOUND",
  "RESTAURANT_CLOSED",
  "PROFILE_NOT_FOUND",
  "DIET_VIOLATION",
  "JAIN_DIET_VIOLATION",
  "ALLERGEN_VIOLATION",
  "CART_RESTAURANT_MISMATCH",
  "MAXIMUM_QUANTITY_EXCEEDED",
] as const;

function mapAddToCartRpcError(rawMessage: string): string {
  for (const code of KNOWN_ADD_TO_CART_ERROR_CODES) {
    if (
      rawMessage === code ||
      rawMessage.startsWith(`${code}:`) ||
      rawMessage.startsWith(`${code} `)
    ) {
      return rawMessage;
    }
  }
  return "ADD_TO_CART_FAILED";
}

/**
 * Add a dish to the authenticated user's cart using the atomic PostgreSQL
 * `add_to_cart_atomic` RPC (serialized per user via advisory lock so
 * simultaneous adds cannot lose updates or exceed quantity 50).
 * Falls back to the legacy path ONLY if the migration has not been applied yet
 * (`PGRST202` / function not found) — never on domain/validation errors.
 */
export async function addToCart(
  userId: string,
  input: {
    dishId: string;
    quantity: number;
  }
): Promise<CartResult> {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const filters = addToCartSchema.parse(input);
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.rpc("add_to_cart_atomic", {
    p_user_id: userId,
    p_dish_id: filters.dishId,
    p_quantity: filters.quantity,
  });

  if (!error) {
    if (
      data &&
      typeof data === "object" &&
      "cartId" in data &&
      "restaurantId" in data &&
      "items" in data
    ) {
      return data as CartResult;
    }
    throw new Error("ADD_TO_CART_FAILED");
  }

  const pgCode = error.code ?? "";
  const isMissingRpc =
    pgCode === "PGRST202" ||
    error.message.includes("Could not find the function public.add_to_cart_atomic");

  if (!isMissingRpc) {
    throw new Error(mapAddToCartRpcError(error.message));
  }

  console.warn("ADD_TO_CART_ATOMIC_NOT_DEPLOYED: using legacy fallback");
  return addToCartLegacy(userId, filters);
}

async function addToCartLegacy(
  userId: string,
  filters: {
    dishId: string;
    quantity: number;
  }
): Promise<CartResult> {
  const supabase = getSupabaseAdmin();

  // Wave 1: independent reads — dish, safety profile, and active cart.
  const [dish, profile, existingCart] = await Promise.all([
    getDishById(filters.dishId),
    getUserSafetyProfile(userId),
    getActiveCart(userId),
  ]);

  if (!dish) {
    throw new Error("DISH_NOT_FOUND");
  }

  const dishPrice = Number(dish.price);
  if (!Number.isFinite(dishPrice) || dishPrice <= 0) {
    throw new Error("INVALID_DISH_PRICE");
  }

  // Wave 2: restaurant availability + existing item lookup (only when reusing
  // a cart belonging to the same restaurant).
  const canLookupExistingItem = Boolean(
    existingCart && existingCart.restaurant_id === dish.restaurant_id
  );

  const [restaurant, existingItemResult] = await Promise.all([
    getRestaurantById(dish.restaurant_id),
    canLookupExistingItem && existingCart
      ? supabase
          .from("cart_items")
          .select("id, quantity")
          .eq("cart_id", existingCart.id)
          .eq("dish_id", dish.id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (!restaurant) {
    throw new Error("RESTAURANT_NOT_FOUND");
  }

  if (!restaurant.is_open) {
    throw new Error("RESTAURANT_CLOSED");
  }

  // Enforce the user's saved dietary restrictions.
  assertDishAllowed(dish, profile);

  // Reuse matching cart, rebind an empty active cart, or create a new one
  // (enforces cross-restaurant guard whenever items are present).
  const cart = await getOrCreateCart(userId, restaurant.id, existingCart);

  if (existingItemResult.error) {
    throw new Error("CART_LOOKUP_FAILED");
  }

  const existingItem = existingItemResult.data;

  const newQuantity =
    (existingItem?.quantity ?? 0) + filters.quantity;

  if (newQuantity > 50) {
    throw new Error("MAXIMUM_QUANTITY_EXCEEDED");
  }

  if (existingItem) {
    const { error } = await supabase
      .from("cart_items")
      .update({
        quantity: newQuantity,
        unit_price: dishPrice,
      })
      .eq("id", existingItem.id)
      .eq("cart_id", cart.id);

    if (error) {
      throw new Error("ADD_TO_CART_FAILED");
    }
  } else {
    const { error } = await supabase
      .from("cart_items")
      .insert({
        cart_id: cart.id,
        dish_id: dish.id,
        quantity: filters.quantity,
        unit_price: dishPrice,
      });

    if (error) {
      throw new Error("ADD_TO_CART_FAILED");
    }
  }

  // Update cart timestamp (preserves existing write ordering).
  await supabase
    .from("carts")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", cart.id)
    .eq("user_id", userId);

  return buildCartView(cart, restaurant);
}

/**
 * View only the authenticated user's active cart.
 */
export async function viewCart(
  userId: string
): Promise<CartResult> {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const supabase = getSupabaseAdmin();

  const cart = await getActiveCart(userId);

  if (!cart) {
    throw new Error("ACTIVE_CART_NOT_FOUND");
  }

  const [restaurant, cartItemsResult] = await Promise.all([
    getRestaurantById(cart.restaurant_id),
    supabase
      .from("cart_items")
      .select("id, cart_id, dish_id, quantity, unit_price")
      .eq("cart_id", cart.id),
  ]);

  if (!restaurant) {
    throw new Error("RESTAURANT_NOT_FOUND");
  }

  if (cartItemsResult.error) {
    throw new Error("CART_LOOKUP_FAILED");
  }

  return formatCartResult(cart, restaurant, cartItemsResult.data ?? []);
}

/**
 * Set the quantity of an existing cart item.
 */
export async function updateCartItem(
  userId: string,
  input: {
    dishId: string;
    quantity: number;
  }
): Promise<CartResult> {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const filters = updateCartItemSchema.parse(input);

  const supabase = getSupabaseAdmin();

  // Wave 1: independent reads — active cart, dish, and safety profile.
  const [cart, dish, profile] = await Promise.all([
    getActiveCart(userId),
    getDishById(filters.dishId),
    getUserSafetyProfile(userId),
  ]);

  if (!cart) {
    throw new Error("ACTIVE_CART_NOT_FOUND");
  }

  if (!dish || dish.restaurant_id !== cart.restaurant_id) {
    throw new Error("DISH_NOT_IN_CART_RESTAURANT");
  }

  const dishPrice = Number(dish.price);
  if (!Number.isFinite(dishPrice) || dishPrice <= 0) {
    throw new Error("INVALID_DISH_PRICE");
  }

  // Wave 2: restaurant availability and cart item lookup are independent.
  const [restaurant, existingItemResult] = await Promise.all([
    getRestaurantById(cart.restaurant_id),
    supabase
      .from("cart_items")
      .select("id")
      .eq("cart_id", cart.id)
      .eq("dish_id", dish.id)
      .maybeSingle(),
  ]);

  if (!restaurant || !restaurant.is_open) {
    throw new Error("RESTAURANT_CLOSED");
  }

  assertDishAllowed(dish, profile);

  if (existingItemResult.error) {
    throw new Error("CART_LOOKUP_FAILED");
  }

  if (!existingItemResult.data) {
    throw new Error("CART_ITEM_NOT_FOUND");
  }

  const { error } = await supabase
    .from("cart_items")
    .update({
      quantity: filters.quantity,
      unit_price: dishPrice,
    })
    .eq("id", existingItemResult.data.id)
    .eq("cart_id", cart.id);

  if (error) {
    throw new Error("CART_UPDATE_FAILED");
  }

  await supabase
    .from("carts")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", cart.id)
    .eq("user_id", userId);

  // Expire any unconsumed order confirmations tied to this cart because quantities changed.
  await supabase
    .from("order_confirmations")
    .update({ expires_at: new Date(Date.now() - 1000).toISOString() })
    .eq("cart_id", cart.id)
    .eq("user_id", userId)
    .is("consumed_at", null)
    .gt("expires_at", new Date().toISOString());

  return buildCartView(cart, restaurant);
}

/**
 * Remove a dish from the authenticated user's active cart.
 */
export async function removeFromCart(
  userId: string,
  dishId: string
): Promise<CartResult> {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const parsedDishId = addToCartSchema.shape.dishId.safeParse(dishId);
  if (!parsedDishId.success) {
    throw new Error("DISH_ID_REQUIRED");
  }

  const supabase = getSupabaseAdmin();

  const cart = await getActiveCart(userId);

  if (!cart) {
    throw new Error("ACTIVE_CART_NOT_FOUND");
  }

  const { data: deletedItems, error } = await supabase
    .from("cart_items")
    .delete()
    .eq("cart_id", cart.id)
    .eq("dish_id", parsedDishId.data)
    .select("id");

  if (error) {
    throw new Error("CART_REMOVE_FAILED");
  }

  if (!deletedItems || deletedItems.length === 0) {
    throw new Error("CART_ITEM_NOT_FOUND");
  }

  await supabase
    .from("carts")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", cart.id)
    .eq("user_id", userId);

  // Expire any unconsumed order confirmations tied to this cart because items changed.
  await supabase
    .from("order_confirmations")
    .update({ expires_at: new Date(Date.now() - 1000).toISOString() })
    .eq("cart_id", cart.id)
    .eq("user_id", userId)
    .is("consumed_at", null)
    .gt("expires_at", new Date().toISOString());

  const [restaurant, cartItemsResult] = await Promise.all([
    getRestaurantById(cart.restaurant_id),
    supabase
      .from("cart_items")
      .select("id, cart_id, dish_id, quantity, unit_price")
      .eq("cart_id", cart.id),
  ]);

  if (!restaurant) {
    throw new Error("RESTAURANT_NOT_FOUND");
  }

  if (cartItemsResult.error) {
    throw new Error("CART_LOOKUP_FAILED");
  }

  return formatCartResult(cart, restaurant, cartItemsResult.data ?? []);
}

const KNOWN_REPLACE_CART_ERROR_CODES = [
  "AUTHENTICATION_REQUIRED",
  "INVALID_QUANTITY",
  "DISH_NOT_FOUND",
  "INVALID_DISH_PRICE",
  "RESTAURANT_NOT_FOUND",
  "RESTAURANT_CLOSED",
  "DISH_NOT_IN_RESTAURANT",
  "PROFILE_NOT_FOUND",
  "DIET_VIOLATION",
  "JAIN_DIET_VIOLATION",
  "ALLERGEN_VIOLATION",
] as const;

function mapReplaceCartRpcError(rawMessage: string): string {
  for (const code of KNOWN_REPLACE_CART_ERROR_CODES) {
    if (
      rawMessage === code ||
      rawMessage.startsWith(`${code}:`) ||
      rawMessage.startsWith(`${code} `)
    ) {
      return rawMessage;
    }
  }
  return "CART_REPLACE_FAILED";
}

/**
 * Atomically replace the authenticated user's active cart with a dish from
 * the target restaurant using the transactional `replace_cart_atomic` RPC.
 */
export async function replaceCart(
  userId: string,
  input: {
    dishId: string;
    quantity: number;
  }
): Promise<CartResult> {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const filters = addToCartSchema.parse(input);
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.rpc("replace_cart_atomic", {
    p_user_id: userId,
    p_dish_id: filters.dishId,
    p_quantity: filters.quantity,
  });

  if (error) {
    throw new Error(mapReplaceCartRpcError(error.message));
  }

  if (
    !data ||
    typeof data !== "object" ||
    !("cartId" in data) ||
    !("restaurantId" in data) ||
    !("items" in data)
  ) {
    throw new Error("CART_REPLACE_FAILED");
  }

  return data as CartResult;
}
