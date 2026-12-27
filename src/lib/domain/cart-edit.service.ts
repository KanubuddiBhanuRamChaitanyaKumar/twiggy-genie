import "server-only";

import { z } from "zod";
import {
  addToCart,
  removeFromCart,
  updateCartItem,
  viewCart,
  type CartResult,
} from "@/lib/domain/cart.service";
import { getDishById } from "@/lib/domain/menu.service";
import { getRestaurantById } from "@/lib/domain/restaurant.service";
import { assertDishAllowed, type SafetyProfile } from "@/lib/domain/safety.service";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { dishIdSchema } from "@/lib/validation/schemas";

export const swapCartItemSchema = z.object({
  oldDishId: dishIdSchema,
  newDishId: dishIdSchema,
  quantity: z.number().int().min(1).max(50).optional(),
});

export class SwapCartPartialError extends Error {
  constructor(
    message: string,
    public readonly reconciliation: {
      rolledBack: boolean;
      cart: CartResult | null;
    }
  ) {
    super(message);
    this.name = "SwapCartPartialError";
  }
}

/**
 * Safely swaps one item in the authenticated user's active cart for another
 * dish from the same restaurant.
 *
 * Concurrency & Atomicity Note:
 * This is a multi-step compensating operation over individual atomic cart RPCs
 * (`add_to_cart_atomic` / `update_cart_item_atomic` + `remove_from_cart_atomic`),
 * NOT a single cross-statement PostgreSQL transaction.
 *
 * Guarantees:
 * - Validates replacement dish existence, restaurant consistency, open status,
 *   positive price, max quantity (50), and saved diet/allergen rules BEFORE any
 *   mutation so invalid swaps never alter the cart.
 * - Adds/updates the replacement dish FIRST so a failed add leaves the original
 *   item intact.
 * - If removing the original item fails afterward, performs a best-effort
 *   compensating rollback to restore the prior state, re-reads the authoritative
 *   cart, and throws `SwapCartPartialError` (NEVER reports success when both
 *   dishes unexpectedly remain).
 */
export async function swapCartItem(
  userId: string,
  input: {
    oldDishId: string;
    newDishId: string;
    quantity?: number;
  }
): Promise<CartResult> {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const parsed = swapCartItemSchema.parse(input);
  const currentCart = await viewCart(userId);

  const oldItem = currentCart.items.find(
    (item) => item.dish_id === parsed.oldDishId
  );
  if (!oldItem) {
    throw new Error("CART_ITEM_NOT_FOUND");
  }

  const targetQuantity = parsed.quantity ?? oldItem.quantity;

  // Same dish requested — delegate directly to atomic quantity update.
  if (parsed.oldDishId === parsed.newDishId) {
    return updateCartItem(userId, {
      dishId: parsed.newDishId,
      quantity: targetQuantity,
    });
  }

  const [newDish, restaurant, profileResult] = await Promise.all([
    getDishById(parsed.newDishId),
    getRestaurantById(currentCart.restaurantId),
    getSupabaseAdmin()
      .from("profiles")
      .select("diet, allergens, default_budget")
      .eq("id", userId)
      .maybeSingle(),
  ]);

  if (!newDish) {
    throw new Error("DISH_NOT_FOUND");
  }

  if (newDish.restaurant_id !== currentCart.restaurantId) {
    throw new Error(
      "CART_RESTAURANT_MISMATCH: Replacement dish must belong to the same restaurant as your current cart."
    );
  }

  if (!restaurant) {
    throw new Error("RESTAURANT_NOT_FOUND");
  }

  if (!restaurant.is_open) {
    throw new Error("RESTAURANT_CLOSED");
  }

  const price = Number(newDish.price);
  if (!Number.isFinite(price) || price <= 0) {
    throw new Error("INVALID_DISH_PRICE");
  }

  if (profileResult.error || !profileResult.data) {
    throw new Error(
      profileResult.error ? "PROFILE_LOOKUP_FAILED" : "PROFILE_NOT_FOUND"
    );
  }

  const safetyProfile: SafetyProfile = {
    diet: profileResult.data.diet,
    allergens: profileResult.data.allergens ?? [],
    defaultBudget: profileResult.data.default_budget,
  };

  // Validate safety BEFORE mutating anything so original item cannot be lost.
  assertDishAllowed(newDish, safetyProfile);

  const existingNewItem = currentCart.items.find(
    (item) => item.dish_id === parsed.newDishId
  );

  // Reject combined quantity > 50 explicitly BEFORE any mutation.
  if (existingNewItem && existingNewItem.quantity + targetQuantity > 50) {
    throw new Error("MAXIMUM_QUANTITY_EXCEEDED");
  }

  // Step 1: Add/update the replacement dish FIRST (if this fails, original is untouched).
  if (existingNewItem) {
    await updateCartItem(userId, {
      dishId: parsed.newDishId,
      quantity: existingNewItem.quantity + targetQuantity,
    });
  } else {
    await addToCart(userId, {
      dishId: parsed.newDishId,
      quantity: targetQuantity,
    });
  }

  // Step 2: Remove the original item (also expires stale unconsumed confirmations).
  try {
    return await removeFromCart(userId, parsed.oldDishId);
  } catch {
    // Best-effort compensating rollback so both dishes are not left unexpectedly.
    let rolledBack = false;
    try {
      if (existingNewItem) {
        await updateCartItem(userId, {
          dishId: parsed.newDishId,
          quantity: existingNewItem.quantity,
        });
      } else {
        await removeFromCart(userId, parsed.newDishId);
      }
      rolledBack = true;
    } catch {
      rolledBack = false;
    }

    const reconciledCart = await viewCart(userId).catch(() => null);
    throw new SwapCartPartialError(
      rolledBack
        ? "SWAP_PARTIAL_ROLLED_BACK: Could not remove the original item, so the replacement change was reverted. Please review your cart and try again."
        : "SWAP_PARTIAL_REMOVE_FAILED: The replacement dish was added, but removing the original item failed and automatic revert did not complete. Please review your cart before ordering.",
      { rolledBack, cart: reconciledCart }
    );
  }
}
