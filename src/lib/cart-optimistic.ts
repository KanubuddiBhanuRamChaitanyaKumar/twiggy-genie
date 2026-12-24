import type { Cart, CartItem, Dish, Restaurant } from "@/types/catalog";

export type PendingCartMutation =
  | {
      seq: number;
      kind: "add";
      dishId: string;
      quantity: number;
      dish: Dish;
      restaurant?: Restaurant | null;
      applyOptimistic: boolean;
    }
  | {
      seq: number;
      kind: "setQuantity";
      dishId: string;
      quantity: number;
    }
  | {
      seq: number;
      kind: "remove";
      dishId: string;
    }
  | {
      seq: number;
      kind: "replace";
      dishId: string;
      quantity: number;
      dish: Dish;
      restaurant: Restaurant;
    };

export const MAX_DISH_QUANTITY = 50;
export const OPTIMISTIC_CART_ID = "__optimistic__";

function roundCurrency(amount: number): number {
  return Number(amount.toFixed(2));
}

function recalculateCart(cart: Cart, items: CartItem[]): Cart {
  const normalizedItems = items.map((item) => {
    const unitPrice = Number(item.unit_price);
    return {
      ...item,
      unit_price: unitPrice,
      line_total: roundCurrency(unitPrice * item.quantity),
    };
  });

  const itemCount = normalizedItems.reduce(
    (sum, item) => sum + item.quantity,
    0
  );
  const subtotal = roundCurrency(
    normalizedItems.reduce((sum, item) => sum + item.line_total, 0)
  );

  return {
    ...cart,
    items: normalizedItems,
    itemCount,
    subtotal,
  };
}

/**
 * Derive the displayed cart by replaying pending/in-flight mutations on top of
 * the latest server-confirmed cart snapshot. Never mutates `baseCart`.
 */
export function replayCartMutations(
  baseCart: Cart | null,
  queue: readonly PendingCartMutation[]
): Cart | null {
  let current: Cart | null = baseCart
    ? {
        ...baseCart,
        items: baseCart.items.map((item) => ({ ...item })),
      }
    : null;

  for (const mutation of queue) {
    if (mutation.kind === "replace") {
      const unitPrice = Number(mutation.dish.price);
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        continue;
      }

      const nextQty = Math.min(
        MAX_DISH_QUANTITY,
        Math.max(1, mutation.quantity)
      );
      const newItem: CartItem = {
        dish_id: mutation.dish.id,
        quantity: nextQty,
        unit_price: unitPrice,
        name: mutation.dish.name,
        veg_type: mutation.dish.veg_type,
        allergens: mutation.dish.allergens ?? [],
        line_total: roundCurrency(unitPrice * nextQty),
      };

      current = recalculateCart(
        {
          cartId: current?.cartId ?? OPTIMISTIC_CART_ID,
          restaurantId: mutation.restaurant.id,
          restaurantName: mutation.restaurant.name,
          items: [],
          itemCount: 0,
          subtotal: 0,
        },
        [newItem]
      );
      continue;
    }

    if (mutation.kind === "add") {
      if (!mutation.applyOptimistic) {
        continue;
      }

      const unitPrice = Number(mutation.dish.price);
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        continue;
      }

      const targetRestaurantId =
        mutation.dish.restaurant_id ?? mutation.restaurant?.id;

      if (!current) {
        if (!mutation.restaurant || !targetRestaurantId) {
          continue;
        }
        const newItem: CartItem = {
          dish_id: mutation.dish.id,
          quantity: Math.min(MAX_DISH_QUANTITY, mutation.quantity),
          unit_price: unitPrice,
          name: mutation.dish.name,
          veg_type: mutation.dish.veg_type,
          allergens: mutation.dish.allergens ?? [],
          line_total: roundCurrency(
            unitPrice * Math.min(MAX_DISH_QUANTITY, mutation.quantity)
          ),
        };
        current = recalculateCart(
          {
            cartId: OPTIMISTIC_CART_ID,
            restaurantId: mutation.restaurant.id,
            restaurantName: mutation.restaurant.name,
            items: [],
            itemCount: 0,
            subtotal: 0,
          },
          [newItem]
        );
        continue;
      }

      // Preserve single-restaurant cart guard when the cart still has items.
      // An empty cart may safely switch to the requested restaurant.
      if (
        targetRestaurantId &&
        current.items.length > 0 &&
        current.restaurantId !== targetRestaurantId
      ) {
        continue;
      }

      const existingIndex = current.items.findIndex(
        (item) => item.dish_id === mutation.dishId
      );

      if (existingIndex >= 0) {
        const existing = current.items[existingIndex];
        const nextQty = Math.min(
          MAX_DISH_QUANTITY,
          existing.quantity + mutation.quantity
        );
        const nextItems = current.items.map((item, idx) =>
          idx === existingIndex
            ? { ...item, quantity: nextQty, unit_price: unitPrice }
            : item
        );
        current = recalculateCart(current, nextItems);
      } else {
        const switchedEmptyCart =
          current.items.length === 0 &&
          Boolean(
            targetRestaurantId && current.restaurantId !== targetRestaurantId
          );
        const nextBaseCart =
          switchedEmptyCart && mutation.restaurant
            ? {
                ...current,
                restaurantId: mutation.restaurant.id,
                restaurantName: mutation.restaurant.name,
              }
            : current;
        const nextQty = Math.min(MAX_DISH_QUANTITY, mutation.quantity);
        const newItem: CartItem = {
          dish_id: mutation.dish.id,
          quantity: nextQty,
          unit_price: unitPrice,
          name: mutation.dish.name,
          veg_type: mutation.dish.veg_type,
          allergens: mutation.dish.allergens ?? [],
          line_total: roundCurrency(unitPrice * nextQty),
        };
        current = recalculateCart(nextBaseCart, [...current.items, newItem]);
      }
      continue;
    }

    if (!current) {
      continue;
    }

    if (mutation.kind === "setQuantity") {
      const existingIndex = current.items.findIndex(
        (item) => item.dish_id === mutation.dishId
      );
      if (existingIndex < 0) {
        continue;
      }
      const nextQty = Math.min(MAX_DISH_QUANTITY, Math.max(1, mutation.quantity));
      const nextItems = current.items.map((item, idx) =>
        idx === existingIndex ? { ...item, quantity: nextQty } : item
      );
      current = recalculateCart(current, nextItems);
      continue;
    }

    if (mutation.kind === "remove") {
      const nextItems = current.items.filter(
        (item) => item.dish_id !== mutation.dishId
      );
      if (nextItems.length !== current.items.length) {
        current = recalculateCart(current, nextItems);
      }
    }
  }

  return current;
}

/**
 * Append a new mutation to the FIFO queue, safely coalescing queued
 * (not-yet-started) operations for the same dish to avoid redundant requests.
 */
export function enqueueCartMutation(
  queue: readonly PendingCartMutation[],
  incoming: PendingCartMutation,
  inFlightSeq: number | null
): PendingCartMutation[] {
  const next = [...queue];

  if (incoming.kind === "setQuantity" || incoming.kind === "remove") {
    for (let i = next.length - 1; i >= 0; i--) {
      const entry = next[i];
      if (entry.seq === inFlightSeq || entry.kind === "replace") {
        break;
      }
      if (entry.dishId !== incoming.dishId) {
        continue;
      }

      if (entry.kind === "setQuantity") {
        next[i] = incoming;
        return next;
      }

      if (entry.kind === "add" && incoming.kind === "remove") {
        // User removed an item before its queued POST even started.
        next.splice(i, 1);
        return next;
      }

      break;
    }
  }

  next.push(incoming);
  return next;
}

export function getPendingDishIds(
  queue: readonly PendingCartMutation[]
): Set<string> {
  const ids = new Set<string>();
  for (const item of queue) {
    ids.add(item.dishId);
  }
  return ids;
}
