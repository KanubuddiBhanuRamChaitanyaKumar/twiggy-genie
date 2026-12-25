import "server-only";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getDishById, type Dish } from "@/lib/domain/menu.service";
import { getRestaurantById } from "@/lib/domain/restaurant.service";
import { assertDishAllowed, checkCartBudget } from "@/lib/domain/safety.service";
import { dishIdSchema, restaurantIdSchema, type Allergen, type Diet } from "@/lib/validation/schemas";

export const createGroupOrderSchema = z.object({
  restaurantId: restaurantIdSchema,
  title: z.string().trim().min(2).max(80).default("Group Order"),
});

export const addGroupOrderItemSchema = z.object({
  shareCode: z.string().trim().min(12).max(64).optional(),
  dishId: dishIdSchema,
  quantity: z.number().int().min(1).max(20),
  participantName: z.string().trim().min(1).max(60).optional(),
});

export const submitGroupOrderSchema = z.object({
  confirmSubmit: z.literal(true),
});

export interface GroupOrderParticipantSummary {
  participantId: string;
  participantName: string;
  diet: Diet;
  allergens: Allergen[];
  subtotal: number;
  items: Array<{
    id: string;
    dishId: string;
    dishName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    vegType: string;
    allergens: string[];
  }>;
  safetyWarnings: string[];
}

export interface GroupOrderView {
  id: string;
  ownerId: string;
  isOwner: boolean;
  restaurantId: string;
  restaurantName: string;
  title: string;
  shareCode: string;
  status: "OPEN" | "SUBMITTED" | "CANCELLED";
  totalItems: number;
  subtotal: number;
  requiresConfirmation: boolean;
  confirmationReason: string | null;
  unresolvedRestrictions: string[];
  participants: GroupOrderParticipantSummary[];
  createdAt: string;
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const msg = error.message ?? "";
  return code === "42P01" || code === "PGRST205" || /relation .*group_orders.* does not exist/i.test(msg);
}

export async function createGroupOrder(
  ownerId: string,
  input: z.infer<typeof createGroupOrderSchema>
) {
  if (!ownerId) throw new Error("AUTHENTICATION_REQUIRED");
  const parsed = createGroupOrderSchema.parse(input);
  const restaurant = await getRestaurantById(parsed.restaurantId);
  if (!restaurant) throw new Error("RESTAURANT_NOT_FOUND");
  if (!restaurant.is_open) throw new Error("RESTAURANT_CLOSED");

  const shareCode = randomBytes(16).toString("base64url");
  const { data, error } = await getSupabaseAdmin()
    .from("group_orders")
    .insert({
      owner_id: ownerId,
      restaurant_id: restaurant.id,
      title: parsed.title,
      share_code: shareCode,
      status: "OPEN",
    })
    .select("id, owner_id, restaurant_id, title, share_code, status, created_at")
    .single();

  if (error) {
    if (isMissingTableError(error)) throw new Error("GROUP_ORDERS_UNAVAILABLE");
    throw new Error("GROUP_ORDER_CREATE_FAILED");
  }

  return {
    id: data.id as string,
    ownerId: data.owner_id as string,
    restaurantId: data.restaurant_id as string,
    restaurantName: restaurant.name,
    title: data.title as string,
    shareCode: data.share_code as string,
    shareUrl: `/api/group-orders/${data.id}?code=${encodeURIComponent(data.share_code as string)}`,
    status: data.status as "OPEN",
    createdAt: data.created_at as string,
  };
}

export async function listMyGroupOrders(userId: string) {
  if (!userId) throw new Error("AUTHENTICATION_REQUIRED");
  const supabase = getSupabaseAdmin();

  const { data: owned, error: ownedErr } = await supabase
    .from("group_orders")
    .select("id, owner_id, restaurant_id, title, share_code, status, created_at")
    .eq("owner_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (ownedErr) {
    if (isMissingTableError(ownedErr)) throw new Error("GROUP_ORDERS_UNAVAILABLE");
    throw new Error("GROUP_ORDER_LOOKUP_FAILED");
  }

  return (owned ?? []).map((row) => ({
    id: row.id as string,
    restaurantId: row.restaurant_id as string,
    title: row.title as string,
    shareCode: row.share_code as string,
    status: row.status as string,
    createdAt: row.created_at as string,
  }));
}

export async function getGroupOrderView(
  viewerId: string,
  groupId: string,
  shareCode?: string | null
): Promise<GroupOrderView> {
  if (!viewerId) throw new Error("AUTHENTICATION_REQUIRED");
  const idCheck = z.string().uuid().safeParse(groupId);
  if (!idCheck.success) throw new Error("INVALID_GROUP_ORDER_ID");

  const supabase = getSupabaseAdmin();
  const { data: group, error: groupErr } = await supabase
    .from("group_orders")
    .select("id, owner_id, restaurant_id, title, share_code, status, created_at")
    .eq("id", idCheck.data)
    .maybeSingle();

  if (groupErr) {
    if (isMissingTableError(groupErr)) throw new Error("GROUP_ORDERS_UNAVAILABLE");
    throw new Error("GROUP_ORDER_LOOKUP_FAILED");
  }
  if (!group) throw new Error("GROUP_ORDER_NOT_FOUND");

  const { data: items, error: itemsErr } = await supabase
    .from("group_order_items")
    .select(
      "id, participant_id, participant_name, dish_id, dish_name, veg_type, jain_friendly, allergens, quantity, unit_price"
    )
    .eq("group_order_id", group.id)
    .order("created_at", { ascending: true });

  if (itemsErr) throw new Error("GROUP_ORDER_LOOKUP_FAILED");

  const isOwner = group.owner_id === viewerId;
  const isParticipant = (items ?? []).some((i) => i.participant_id === viewerId);
  const hasValidShareCode = Boolean(shareCode && shareCode === group.share_code);

  if (!isOwner && !isParticipant && !hasValidShareCode) {
    throw new Error("GROUP_ORDER_FORBIDDEN");
  }

  const restaurant = await getRestaurantById(group.restaurant_id as string);
  const participantIds = Array.from(
    new Set((items ?? []).map((i) => i.participant_id as string))
  );
  const { data: profiles } =
    participantIds.length > 0
      ? await supabase
          .from("profiles")
          .select("id, diet, allergens, default_budget")
          .in("id", participantIds)
      : { data: [] as Array<{ id: string; diet: string; allergens: string[]; default_budget: number | null }> };

  const profileById = new Map(
    (profiles ?? []).map((p) => [
      p.id as string,
      {
        diet: (p.diet ?? "any") as Diet,
        allergens: Array.isArray(p.allergens) ? (p.allergens as Allergen[]) : [],
        defaultBudget:
          p.default_budget !== null && p.default_budget !== undefined
            ? Number(p.default_budget)
            : null,
      },
    ])
  );

  const byParticipant = new Map<string, GroupOrderParticipantSummary>();
  const unresolvedRestrictions: string[] = [];
  let totalItems = 0;
  let subtotal = 0;

  for (const row of items ?? []) {
    const pid = row.participant_id as string;
    const pName = String(row.participant_name ?? "Guest");
    const qty = Number(row.quantity);
    const unitPrice = Number(row.unit_price);
    const lineTotal = Number((qty * unitPrice).toFixed(2));
    totalItems += qty;
    subtotal += lineTotal;

    const pProfile = profileById.get(pid) ?? {
      diet: "any" as Diet,
      allergens: [] as Allergen[],
      defaultBudget: null,
    };

    let summary = byParticipant.get(pid);
    if (!summary) {
      summary = {
        participantId: pid,
        participantName: pName,
        diet: pProfile.diet,
        allergens: pProfile.allergens,
        subtotal: 0,
        items: [],
        safetyWarnings: [],
      };
      byParticipant.set(pid, summary);
    }

    const dishLike = {
      id: row.dish_id as string,
      restaurant_id: group.restaurant_id as string,
      name: String(row.dish_name),
      veg_type: String(row.veg_type) as Dish["veg_type"],
      jain_friendly: Boolean(row.jain_friendly),
      spice_level: 0,
      allergens: Array.isArray(row.allergens) ? (row.allergens as string[]) : [],
      price: unitPrice,
      prep_minutes: 0,
      rating: 0,
    };

    try {
      assertDishAllowed(dishLike, pProfile);
    } catch (err) {
      const msg = `${pName}: ${err instanceof Error ? err.message : "SAFETY_VIOLATION"}`;
      summary.safetyWarnings.push(msg);
      unresolvedRestrictions.push(msg);
    }

    summary.subtotal = Number((summary.subtotal + lineTotal).toFixed(2));
    summary.items.push({
      id: row.id as string,
      dishId: row.dish_id as string,
      dishName: String(row.dish_name),
      quantity: qty,
      unitPrice,
      lineTotal,
      vegType: String(row.veg_type),
      allergens: dishLike.allergens,
    });
  }

  const ownerProfile = profileById.get(group.owner_id as string) ?? {
    diet: "any" as Diet,
    allergens: [] as Allergen[],
    defaultBudget: null,
  };
  const budgetCheck = checkCartBudget(Number(subtotal.toFixed(2)), ownerProfile);

  return {
    id: group.id as string,
    ownerId: group.owner_id as string,
    isOwner,
    restaurantId: group.restaurant_id as string,
    restaurantName: restaurant?.name ?? (group.restaurant_id as string),
    title: String(group.title),
    shareCode: isOwner ? String(group.share_code) : "",
    status: group.status as "OPEN" | "SUBMITTED" | "CANCELLED",
    totalItems,
    subtotal: Number(subtotal.toFixed(2)),
    requiresConfirmation: budgetCheck.requiresConfirmation,
    confirmationReason: budgetCheck.confirmationReason,
    unresolvedRestrictions,
    participants: Array.from(byParticipant.values()),
    createdAt: String(group.created_at),
  };
}

export async function addGroupOrderItem(
  userId: string,
  groupId: string,
  input: z.infer<typeof addGroupOrderItemSchema>
): Promise<GroupOrderView> {
  if (!userId) throw new Error("AUTHENTICATION_REQUIRED");
  const idCheck = z.string().uuid().safeParse(groupId);
  if (!idCheck.success) throw new Error("INVALID_GROUP_ORDER_ID");
  const parsed = addGroupOrderItemSchema.parse(input);

  const supabase = getSupabaseAdmin();
  const { data: group, error: groupErr } = await supabase
    .from("group_orders")
    .select("id, owner_id, restaurant_id, share_code, status")
    .eq("id", idCheck.data)
    .maybeSingle();

  if (groupErr) {
    if (isMissingTableError(groupErr)) throw new Error("GROUP_ORDERS_UNAVAILABLE");
    throw new Error("GROUP_ORDER_LOOKUP_FAILED");
  }
  if (!group) throw new Error("GROUP_ORDER_NOT_FOUND");
  if (group.status !== "OPEN") throw new Error("GROUP_ORDER_CLOSED");

  const isOwner = group.owner_id === userId;
  if (!isOwner && parsed.shareCode !== group.share_code) {
    throw new Error("GROUP_ORDER_FORBIDDEN");
  }

  const dish = await getDishById(parsed.dishId);
  if (!dish) throw new Error("DISH_NOT_FOUND");
  if (Number(dish.price) <= 0 || !Number.isFinite(Number(dish.price))) {
    throw new Error("INVALID_DISH_PRICE");
  }
  if (dish.restaurant_id !== group.restaurant_id) {
    throw new Error("CART_RESTAURANT_MISMATCH");
  }

  const restaurant = await getRestaurantById(dish.restaurant_id);
  if (!restaurant) throw new Error("RESTAURANT_NOT_FOUND");
  if (!restaurant.is_open) throw new Error("RESTAURANT_CLOSED");

  // Enforce the participant's OWN current diet & allergen restrictions.
  const { data: profile, error: profileErr } = await supabase
    .from("profiles")
    .select("full_name, diet, allergens, default_budget")
    .eq("id", userId)
    .maybeSingle();
  if (profileErr) throw new Error("PROFILE_LOOKUP_FAILED");
  if (!profile) throw new Error("PROFILE_NOT_FOUND");

  assertDishAllowed(dish, {
    diet: (profile.diet ?? "any") as Diet,
    allergens: Array.isArray(profile.allergens) ? (profile.allergens as Allergen[]) : [],
    defaultBudget:
      profile.default_budget !== null && profile.default_budget !== undefined
        ? Number(profile.default_budget)
        : null,
  });

  const displayName =
    parsed.participantName ||
    (typeof profile.full_name === "string" && profile.full_name.trim()
      ? profile.full_name.trim()
      : "Participant");

  const { error: insertErr } = await supabase.from("group_order_items").insert({
    group_order_id: group.id,
    participant_id: userId,
    participant_name: displayName,
    dish_id: dish.id,
    dish_name: dish.name,
    veg_type: dish.veg_type,
    jain_friendly: dish.jain_friendly,
    allergens: dish.allergens ?? [],
    quantity: parsed.quantity,
    unit_price: Number(dish.price),
  });

  if (insertErr) throw new Error("GROUP_ORDER_UPDATE_FAILED");

  return getGroupOrderView(userId, group.id as string, group.share_code as string);
}

export async function submitGroupOrder(
  ownerId: string,
  groupId: string,
  input: z.infer<typeof submitGroupOrderSchema>
): Promise<GroupOrderView> {
  if (!ownerId) throw new Error("AUTHENTICATION_REQUIRED");
  const idCheck = z.string().uuid().safeParse(groupId);
  if (!idCheck.success) throw new Error("INVALID_GROUP_ORDER_ID");
  submitGroupOrderSchema.parse(input);

  const view = await getGroupOrderView(ownerId, idCheck.data);
  if (!view.isOwner) throw new Error("GROUP_ORDER_OWNER_ONLY");
  if (view.status !== "OPEN") throw new Error("GROUP_ORDER_CLOSED");
  if (view.totalItems === 0) throw new Error("CART_IS_EMPTY");
  if (view.unresolvedRestrictions.length > 0) {
    throw new Error("GROUP_ORDER_SAFETY_CONFLICT");
  }

  const { error } = await getSupabaseAdmin()
    .from("group_orders")
    .update({
      status: "SUBMITTED",
      submitted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", view.id)
    .eq("owner_id", ownerId)
    .eq("status", "OPEN");

  if (error) throw new Error("GROUP_ORDER_SUBMIT_FAILED");

  return getGroupOrderView(ownerId, view.id);
}
