import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { assertDishAllowed, type SafetyProfile } from "@/lib/domain/safety.service";
import type { Dish } from "@/lib/domain/menu.service";
import type { Allergen, Diet } from "@/lib/validation/schemas";

export interface FavoriteDishMemory {
  dishId: string;
  name: string;
  restaurantId: string;
  restaurantName: string;
  orderCount: number;
  lastOrderedAt: string;
  currentPrice: number | null;
  safeUnderCurrentProfile: boolean;
  safetyConflict: string | null;
}

export interface FavoriteRestaurantMemory {
  restaurantId: string;
  restaurantName: string;
  orderCount: number;
  lastOrderedAt: string;
  usualDishes: FavoriteDishMemory[];
}

export interface UserPreferenceMemory {
  totalOrders: number;
  restaurants: FavoriteRestaurantMemory[];
  favoriteDishes: FavoriteDishMemory[];
  currentProfile: {
    diet: Diet;
    allergens: Allergen[];
    defaultBudget: number | null;
  };
}

/**
 * Builds isolated, read-only preference memory from the authenticated user's
 * own past orders. Every remembered dish is re-validated against the user's
 * CURRENT diet/allergen profile so stale history can never override safety rules.
 */
export async function getUserPreferenceMemory(
  userId: string
): Promise<UserPreferenceMemory> {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const supabase = getSupabaseAdmin();

  const [{ data: profileRow, error: profileError }, { data: orders, error: ordersError }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("diet, allergens, default_budget")
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("orders")
        .select("id, restaurant_id, status, created_at")
        .eq("user_id", userId)
        .neq("status", "CANCELLED")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

  if (profileError) throw new Error("PROFILE_LOOKUP_FAILED");
  if (ordersError) throw new Error("ORDER_HISTORY_FAILED");

  const currentProfile: SafetyProfile & { defaultBudget: number | null } = {
    diet: (profileRow?.diet ?? "any") as Diet,
    allergens: Array.isArray(profileRow?.allergens)
      ? (profileRow.allergens as Allergen[])
      : [],
    defaultBudget:
      profileRow?.default_budget !== null && profileRow?.default_budget !== undefined
        ? Number(profileRow.default_budget)
        : null,
  };

  const orderRows = orders ?? [];
  if (orderRows.length === 0) {
    return {
      totalOrders: 0,
      restaurants: [],
      favoriteDishes: [],
      currentProfile,
    };
  }

  const orderIds = orderRows.map((o) => o.id as string);
  const restIds = Array.from(
    new Set(orderRows.map((o) => o.restaurant_id as string).filter(Boolean))
  );

  const [{ data: orderItems, error: itemsError }, { data: restaurantRows }] =
    await Promise.all([
      supabase
        .from("order_items")
        .select("order_id, dish_id, dish_name, quantity")
        .in("order_id", orderIds),
      restIds.length > 0
        ? supabase.from("restaurants").select("id, name").in("id", restIds)
        : Promise.resolve({ data: [] as Array<{ id: string; name: string }> }),
    ]);

  if (itemsError) throw new Error("ORDER_ITEMS_LOOKUP_FAILED");

  const restNameById = new Map<string, string>(
    (restaurantRows ?? []).map((r) => [r.id as string, r.name as string])
  );
  const orderById = new Map(orderRows.map((o) => [o.id as string, o]));

  const dishIds = Array.from(
    new Set((orderItems ?? []).map((i) => i.dish_id as string).filter(Boolean))
  );
  const { data: liveDishes } =
    dishIds.length > 0
      ? await supabase
          .from("dishes")
          .select(
            "id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating"
          )
          .in("id", dishIds)
      : { data: [] as Dish[] };
  const liveDishById = new Map<string, Dish>(
    ((liveDishes ?? []) as Dish[]).map((d) => [d.id, d])
  );

  const dishStats = new Map<string, FavoriteDishMemory>();
  const restStats = new Map<
    string,
    { restaurantId: string; restaurantName: string; orderCount: number; lastOrderedAt: string }
  >();

  for (const order of orderRows) {
    const rid = order.restaurant_id as string;
    if (!rid) continue;
    const prev = restStats.get(rid);
    const createdAt = String(order.created_at ?? "");
    if (!prev) {
      restStats.set(rid, {
        restaurantId: rid,
        restaurantName: restNameById.get(rid) ?? rid,
        orderCount: 1,
        lastOrderedAt: createdAt,
      });
    } else {
      prev.orderCount += 1;
      if (createdAt > prev.lastOrderedAt) prev.lastOrderedAt = createdAt;
    }
  }

  for (const item of orderItems ?? []) {
    const order = orderById.get(item.order_id as string);
    if (!order) continue;
    const dishId = item.dish_id as string;
    const restaurantId = order.restaurant_id as string;
    const createdAt = String(order.created_at ?? "");
    const liveDish = liveDishById.get(dishId);

    let safeUnderCurrentProfile = false;
    let safetyConflict: string | null = null;
    if (!liveDish) {
      safetyConflict = "DISH_UNAVAILABLE";
    } else {
      try {
        assertDishAllowed(liveDish, currentProfile);
        safeUnderCurrentProfile = true;
      } catch (err) {
        safetyConflict =
          err instanceof Error ? err.message : "SAFETY_VIOLATION";
      }
    }

    const existing = dishStats.get(dishId);
    if (!existing) {
      dishStats.set(dishId, {
        dishId,
        name: liveDish?.name ?? String(item.dish_name ?? dishId),
        restaurantId,
        restaurantName: restNameById.get(restaurantId) ?? restaurantId,
        orderCount: 1,
        lastOrderedAt: createdAt,
        currentPrice: liveDish ? Number(liveDish.price) : null,
        safeUnderCurrentProfile,
        safetyConflict,
      });
    } else {
      existing.orderCount += 1;
      if (createdAt > existing.lastOrderedAt) {
        existing.lastOrderedAt = createdAt;
      }
    }
  }

  const favoriteDishes = Array.from(dishStats.values())
    .sort(
      (a, b) =>
        b.orderCount - a.orderCount ||
        b.lastOrderedAt.localeCompare(a.lastOrderedAt)
    )
    .slice(0, 10);

  const restaurants: FavoriteRestaurantMemory[] = Array.from(restStats.values())
    .sort(
      (a, b) =>
        b.orderCount - a.orderCount ||
        b.lastOrderedAt.localeCompare(a.lastOrderedAt)
    )
    .slice(0, 5)
    .map((rest) => ({
      ...rest,
      usualDishes: favoriteDishes
        .filter((d) => d.restaurantId === rest.restaurantId)
        .slice(0, 3),
    }));

  return {
    totalOrders: orderRows.length,
    restaurants,
    favoriteDishes,
    currentProfile,
  };
}
