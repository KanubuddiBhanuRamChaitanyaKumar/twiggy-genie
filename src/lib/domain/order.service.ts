import "server-only";

import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { viewCart } from "@/lib/domain/cart.service";
import { getRestaurantById } from "@/lib/domain/restaurant.service";
import { getDishById } from "@/lib/domain/menu.service";
import { calculateDeliveryEta } from "@/lib/domain/eta.service";
import { advanceOrderIfDue } from "@/lib/domain/order-simulator.service";
import {
  assertCartSafe,
  checkCartBudget,
  type SafetyProfile,
} from "@/lib/domain/safety.service";
import { cancelOrderSchema, placeOrderSchema } from "@/lib/validation/schemas";

const DELIVERY_FEE_INR = 30;
const CONFIRMATION_VALIDITY_MINUTES = 10;

const KNOWN_PLACE_ORDER_ERRORS = [
  "AUTHENTICATION_REQUIRED",
  "USER_APPROVAL_REQUIRED",
  "CONFIRMATION_NOT_FOUND",
  "CONFIRMATION_EXPIRED",
  "CONFIRMATION_ALREADY_USED",
  "INVALID_CONFIRMATION_ID",
  "CART_IS_EMPTY",
  "RESTAURANT_CLOSED",
  "DIET_VIOLATION",
  "JAIN_DIET_VIOLATION",
  "ALLERGEN_VIOLATION",
  "PRICE_CHANGED",
  "INVALID_DISH_PRICE",
] as const;

const KNOWN_CANCEL_ORDER_ERRORS = [
  "AUTHENTICATION_REQUIRED",
  "ORDER_NOT_FOUND",
  "ORDER_NOT_CANCELLABLE",
] as const;

function extractKnownOrderError(
  rawMessage: string,
  knownCodes: readonly string[],
  fallback: string
): string {
  for (const code of knownCodes) {
    if (
      rawMessage === code ||
      rawMessage.startsWith(`${code}:`) ||
      rawMessage.startsWith(`${code} `)
    ) {
      return code;
    }
  }
  return fallback;
}

interface OrderPreview {
  confirmationId: string;
  expiresAt: string;
  restaurant: string;
  items: Array<{
    dishId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  subtotal: number;
  deliveryFee: number;
  total: number;
  etaMinutes: number;
  estimatedDeliveryAt: string;
  deliveryAddress: string;
  requiresConfirmation: boolean;
  confirmationReason: string | null;
}

async function getProfile(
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
 * Create a cart snapshot and an expiring confirmation.
 * The returned confirmation ID is required to place the order.
 */
export async function previewOrder(
  userId: string,
  addressId?: string
): Promise<OrderPreview> {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const supabase = getSupabaseAdmin();

  let targetAddressId: string | null = null;
  if (addressId !== undefined && addressId !== "") {
    const parsedAddressId = z.string().uuid().safeParse(addressId);
    if (!parsedAddressId.success) {
      throw new Error("ADDRESS_ID_REQUIRED");
    }
    targetAddressId = parsedAddressId.data;
  }

  const cart = await viewCart(userId);

  if (cart.items.length === 0) {
    throw new Error("CART_IS_EMPTY");
  }

  let address:
    | {
        id: string;
        user_id: string;
        address_line: string;
        city: string;
        state: string;
        postal_code: string;
        latitude: number;
        longitude: number;
      }
    | null = null;
  let addressError: unknown = null;

  if (targetAddressId) {
    const res = await supabase
      .from("addresses")
      .select(
        "id, user_id, address_line, city, state, postal_code, latitude, longitude"
      )
      .eq("id", targetAddressId)
      .eq("user_id", userId)
      .maybeSingle();
    address = res.data;
    addressError = res.error;
  } else {
    const res = await supabase
      .from("addresses")
      .select(
        "id, user_id, address_line, city, state, postal_code, latitude, longitude"
      )
      .eq("user_id", userId)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    address = res.data;
    addressError = res.error;
  }

  if (addressError) {
    throw new Error("ORDER_PREVIEW_FAILED");
  }

  if (!address) {
    throw new Error("DELIVERY_ADDRESS_NOT_FOUND");
  }

  const restaurant = await getRestaurantById(cart.restaurantId);

  if (!restaurant) {
    throw new Error("RESTAURANT_NOT_FOUND");
  }

  if (!restaurant.is_open) {
    throw new Error("RESTAURANT_CLOSED");
  }

  // Re-fetch current dish records and enforce safety again.
  const currentDishes = await Promise.all(
    cart.items.map((item) => getDishById(item.dish_id))
  );

  if (currentDishes.some((dish) => dish === null)) {
    throw new Error("CART_CONTAINS_UNAVAILABLE_DISH");
  }

  const dishes = currentDishes.filter(
    (dish): dish is NonNullable<typeof dish> => dish !== null
  );

  if (dishes.some((dish) => dish.restaurant_id !== cart.restaurantId)) {
    throw new Error("DISH_NOT_IN_CART_RESTAURANT");
  }

  const profile = await getProfile(userId);

  assertCartSafe(dishes, profile);

  // Verify that cart prices still match the current menu and remain positive.
  const items = cart.items.map((item) => {
    const dish = dishes.find((entry) => entry.id === item.dish_id);
    const currentPrice = dish ? Number(dish.price) : NaN;

    if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
      throw new Error("INVALID_DISH_PRICE");
    }

    if (!dish || currentPrice !== Number(item.unit_price)) {
      throw new Error(
        `PRICE_CHANGED: Price changed for ${item.name}. Please review your cart.`
      );
    }

    return {
      dishId: dish.id,
      name: dish.name,
      quantity: item.quantity,
      unitPrice: currentPrice,
      lineTotal: currentPrice * item.quantity,
    };
  });

  const subtotal = Number(
    items.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2)
  );

  const deliveryFee = DELIVERY_FEE_INR;
  const total = Number((subtotal + deliveryFee).toFixed(2));

  const budgetCheck = checkCartBudget(total, profile);

  const eta = calculateDeliveryEta({
    restaurantLocation: {
      latitude: Number(restaurant.latitude),
      longitude: Number(restaurant.longitude),
    },
    deliveryLocation: {
      latitude: Number(address.latitude),
      longitude: Number(address.longitude),
    },
    preparationMinutes: Math.max(
      ...dishes.map((dish) => Number(dish.prep_minutes))
    ),
  });

  const expiresAt = new Date(
    Date.now() + CONFIRMATION_VALIDITY_MINUTES * 60 * 1000
  ).toISOString();

  const deliveryAddress = {
    address_line: address.address_line,
    city: address.city,
    state: address.state,
    postal_code: address.postal_code,
  };

  const snapshot = {
    cart_id: cart.cartId,
    restaurant_id: restaurant.id,
    restaurant_name: restaurant.name,
    items,
    subtotal,
    delivery_fee: deliveryFee,
    total_amount: total,
    delivery_address: deliveryAddress,
    estimated_delivery: eta.estimatedDeliveryAt,
  };

  const { data: confirmation, error } = await supabase
    .from("order_confirmations")
    .insert({
      user_id: userId,
      cart_id: cart.cartId,
      snapshot,
      total_amount: total,
      expires_at: expiresAt,
    })
    .select("id")
    .single();

  if (error) {
    throw new Error("ORDER_PREVIEW_FAILED");
  }

  return {
    confirmationId: confirmation.id,
    expiresAt,
    restaurant: restaurant.name,
    items,
    subtotal,
    deliveryFee,
    total,
    etaMinutes: eta.totalEtaMinutes,
    estimatedDeliveryAt: eta.estimatedDeliveryAt,
    deliveryAddress: [
      address.address_line,
      address.city,
      address.state,
      address.postal_code,
    ].join(", "),
    requiresConfirmation: budgetCheck.requiresConfirmation,
    confirmationReason: budgetCheck.confirmationReason,
  };
}

/**
 * Place an order using an atomic database function.
 * The function locks and consumes the confirmation exactly once.
 */
export async function placeOrder(
  userId: string,
  input: { confirmationId: string }
): Promise<{ orderId: string; status: string }> {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const filters = placeOrderSchema.parse(input);
  const supabase = getSupabaseAdmin();

  // Defense-in-depth server-side closed-restaurant guard: verify the live
  // restaurant referenced by this user's confirmation snapshot is still open
  // before invoking place_order_atomic (never trust UI or preview-time state).
  if (typeof supabase.from === "function") {
    const { data: confRow, error: confError } = await supabase
      .from("order_confirmations")
      .select("snapshot")
      .eq("id", filters.confirmationId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!confError && confRow) {
      const snapshotRestId = (
        confRow.snapshot as { restaurant_id?: unknown } | null
      )?.restaurant_id;
      if (typeof snapshotRestId === "string" && snapshotRestId.trim()) {
        const restaurant = await getRestaurantById(snapshotRestId);
        if (!restaurant || !restaurant.is_open) {
          throw new Error("RESTAURANT_CLOSED");
        }
      }
    }
  }

  const { data, error } = await supabase.rpc(
    "place_order_atomic",
    {
      p_user_id: userId,
      p_confirmation_id: filters.confirmationId,
    }
  );

  if (error) {
    throw new Error(
      extractKnownOrderError(
        error.message,
        KNOWN_PLACE_ORDER_ERRORS,
        "ORDER_PLACEMENT_FAILED"
      )
    );
  }

  if (typeof data !== "string" || !z.string().uuid().safeParse(data).success) {
    throw new Error("ORDER_PLACEMENT_FAILED");
  }

  return {
    orderId: data,
    status: "PLACED",
  };
}

/**
 * Track an order belonging to the authenticated user.
 */
export async function trackOrder(
  userId: string,
  orderId: string
) {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const parsedOrderId = z.string().uuid().safeParse(orderId);
  if (!parsedOrderId.success) {
    throw new Error("INVALID_ORDER_ID");
  }

  const supabase = getSupabaseAdmin();

  const { data: initialOrder, error } = await supabase
    .from("orders")
    .select(
      "id, restaurant_id, status, subtotal, delivery_fee, total_amount, estimated_delivery, created_at, updated_at"
    )
    .eq("id", parsedOrderId.data)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error("ORDER_TRACKING_FAILED");
  }

  if (!initialOrder) {
    throw new Error("ORDER_NOT_FOUND");
  }

  // Automatic lifecycle progression for eligible orders owned by this user.
  let order = initialOrder;
  try {
    const step = await advanceOrderIfDue(parsedOrderId.data);
    if (step.advanced) {
      const { data: refreshedOrder } = await supabase
        .from("orders")
        .select(
          "id, restaurant_id, status, subtotal, delivery_fee, total_amount, estimated_delivery, created_at, updated_at"
        )
        .eq("id", parsedOrderId.data)
        .eq("user_id", userId)
        .maybeSingle();
      if (refreshedOrder) {
        order = refreshedOrder;
      }
    }
  } catch {
    // Non-fatal: still return the latest persisted order snapshot.
  }

  const { data: events, error: eventError } = await supabase
    .from("order_events")
    .select("previous_status, new_status, event_source, created_at")
    .eq("order_id", parsedOrderId.data)
    .order("created_at", { ascending: true });

  if (eventError) {
    throw new Error("ORDER_TRACKING_FAILED");
  }

  return {
    order,
    events: events ?? [],
  };
}

/**
 * Retrieve line items for an order belonging to the authenticated user.
 */
export async function getOrderItems(
  userId: string,
  orderId: string
) {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const parsedOrderId = z.string().uuid().safeParse(orderId);
  if (!parsedOrderId.success) {
    throw new Error("INVALID_ORDER_ID");
  }

  const supabase = getSupabaseAdmin();

  const { data: order, error: ownerError } = await supabase
    .from("orders")
    .select("id")
    .eq("id", parsedOrderId.data)
    .eq("user_id", userId)
    .maybeSingle();

  if (ownerError) {
    throw new Error("ORDER_ITEMS_LOOKUP_FAILED");
  }

  if (!order) {
    throw new Error("ORDER_NOT_FOUND");
  }

  const { data: rawItems, error: itemsError } = await supabase
    .from("order_items")
    .select("id, dish_id, dish_name, quantity, unit_price")
    .eq("order_id", order.id)
    .order("created_at", { ascending: true });

  if (itemsError) {
    throw new Error("ORDER_ITEMS_LOOKUP_FAILED");
  }

  return (rawItems ?? []).map((row) => {
    const quantity = Number(row.quantity);
    const unitPrice = Number(row.unit_price);
    const lineTotal = Number((quantity * unitPrice).toFixed(2));

    return {
      id: row.id,
      dish_id: row.dish_id,
      dish_name: row.dish_name,
      quantity,
      unit_price: unitPrice,
      line_total: lineTotal,
    };
  });
}

/**
 * Cancel an order owned by the authenticated user.
 * Cancellation is allowed only before OUT_FOR_DELIVERY.
 */
export async function cancelOrder(
  userId: string,
  orderId: string
): Promise<{ orderId: string; status: string }> {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const parsedOrderId = z.string().uuid().safeParse(orderId);
  if (!parsedOrderId.success) {
    throw new Error("INVALID_ORDER_ID");
  }

  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.rpc(
    "cancel_order_atomic",
    {
      p_user_id: userId,
      p_order_id: parsedOrderId.data,
    }
  );

  if (error) {
    throw new Error(
      extractKnownOrderError(
        error.message,
        KNOWN_CANCEL_ORDER_ERRORS,
        "ORDER_CANCELLATION_FAILED"
      )
    );
  }

  return {
    orderId: parsedOrderId.data,
    status: data as string,
  };
}

const KNOWN_CANCEL_APPROVAL_ERRORS = [
  "AUTHENTICATION_REQUIRED",
  "USER_APPROVAL_REQUIRED",
  "APPROVAL_NOT_FOUND",
  "APPROVAL_ORDER_MISMATCH",
  "APPROVAL_ALREADY_USED",
  "APPROVAL_EXPIRED",
  "ORDER_NOT_FOUND",
  "ORDER_NOT_CANCELLABLE",
] as const;

function mapCancelApprovalError(rawMessage: string): string {
  return extractKnownOrderError(
    rawMessage,
    KNOWN_CANCEL_APPROVAL_ERRORS,
    "ORDER_CANCELLATION_FAILED"
  );
}

/**
 * Direct MCP cancellation gate — ALWAYS requires an explicit, server-verified,
 * single-use human approvalId obtained via POST /api/orders/[orderId]/cancel/approve.
 * Fails closed: never falls back to unapproved cancellation.
 */
export async function cancelOrderViaMcp(
  userId: string,
  orderId: string,
  approvalId?: string,
  reason?: string
): Promise<{ orderId: string; status: string }> {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const trimmedApprovalId = approvalId?.trim() ?? "";

  if (!trimmedApprovalId) {
    throw new Error(
      "USER_APPROVAL_REQUIRED: Explicit human approval in Twiggy Genie is required before cancelling an order."
    );
  }

  const parsed = cancelOrderSchema.parse({
    orderId,
    approvalId: trimmedApprovalId,
    reason,
  });

  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.rpc(
    "cancel_order_with_approval_atomic",
    {
      p_user_id: userId,
      p_order_id: parsed.orderId,
      p_approval_id: parsed.approvalId,
      p_reason: parsed.reason || null,
    }
  );

  if (error) {
    const code = error.code ?? "";
    if (
      code === "PGRST202" ||
      code === "42883" ||
      error.message.includes("Could not find the function")
    ) {
      throw new Error("ORDER_CANCELLATION_APPROVAL_UNAVAILABLE");
    }
    throw new Error(mapCancelApprovalError(error.message));
  }

  return {
    orderId: parsed.orderId,
    status: data as string,
  };
}

/**
 * Demo simulator: advance an order by exactly one lifecycle step.
 * Keep this operation server-side; do not expose it as a customer tool.
 */
export async function advanceOrderStatus(
  orderId: string
): Promise<{ orderId: string; status: string }> {
  if (!orderId) {
    throw new Error("ORDER_ID_REQUIRED");
  }

  const parsedOrderId = z.string().uuid().safeParse(orderId);
  if (!parsedOrderId.success) {
    throw new Error("INVALID_ORDER_ID");
  }

  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.rpc(
    "advance_order_status_atomic",
    {
      p_order_id: parsedOrderId.data,
    }
  );

  if (error) {
    throw new Error("ORDER_STATUS_UPDATE_FAILED");
  }

  return {
    orderId: parsedOrderId.data,
    status: data as string,
  };
}

/**
 * List recent orders belonging to the authenticated user.
 */
export async function listOrders(userId: string) {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, restaurant_id, status, subtotal, delivery_fee, total_amount, estimated_delivery, created_at, updated_at"
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    throw new Error("ORDER_HISTORY_FAILED");
  }

  const orders = data ?? [];
  const activeIds = orders
    .filter((o) => {
      const st = String(o.status ?? "").toUpperCase();
      return st !== "DELIVERED" && st !== "CANCELLED";
    })
    .slice(0, 5)
    .map((o) => String(o.id));

  if (activeIds.length > 0) {
    const results = await Promise.allSettled(
      activeIds.map((id) => advanceOrderIfDue(id))
    );
    const anyAdvanced = results.some(
      (r) => r.status === "fulfilled" && r.value.advanced
    );
    if (anyAdvanced) {
      const { data: refreshed } = await supabase
        .from("orders")
        .select(
          "id, restaurant_id, status, subtotal, delivery_fee, total_amount, estimated_delivery, created_at, updated_at"
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(20);
      if (refreshed) return refreshed;
    }
  }

  return orders;
}
