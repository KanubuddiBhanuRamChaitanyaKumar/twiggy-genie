
import { NextResponse } from "next/server";
import { ZodError } from "zod";

import {
  addToCart,
  viewCart,
  updateCartItem,
  removeFromCart,
} from "@/lib/domain/cart.service";

import { requireUser } from "@/lib/domain/auth.service";
import { getRestaurantById } from "@/lib/domain/restaurant.service";
import { dishIdSchema } from "@/lib/validation/schemas";

const CLIENT_CART_ERROR_PREFIXES = [
  "ACTIVE_CART_NOT_FOUND",
  "CART_ITEM_NOT_FOUND",
  "CART_RESTAURANT_MISMATCH",
  "DISH_NOT_IN_CART_RESTAURANT",
  "DISH_NOT_IN_RESTAURANT",
  "DISH_NOT_FOUND",
  "DISH_ID_REQUIRED",
  "INVALID_DISH_PRICE",
  "INVALID_QUANTITY",
  "MAXIMUM_QUANTITY_EXCEEDED",
  "RESTAURANT_NOT_FOUND",
  "RESTAURANT_CLOSED",
  "PROFILE_NOT_FOUND",
  "DIET_VIOLATION",
  "JAIN_DIET_VIOLATION",
  "ALLERGEN_VIOLATION",
] as const;

function resolveCartError(error: unknown, fallback: string) {
  if (error instanceof ZodError) {
    return { status: 400, error: "INVALID_REQUEST" };
  }

  const message = error instanceof Error ? error.message : fallback;

  if (message === "AUTHENTICATION_REQUIRED") {
    return { status: 401, error: "AUTHENTICATION_REQUIRED" };
  }

  const isClientError = CLIENT_CART_ERROR_PREFIXES.some(
    (prefix) =>
      message === prefix ||
      message.startsWith(`${prefix}:`) ||
      message.startsWith(`${prefix} `)
  );

  if (isClientError) {
    return { status: 400, error: message };
  }

  return { status: 500, error: fallback };
}

// GET /api/cart
// View the authenticated user's active cart.
export async function GET() {
  try {
    const user = await requireUser();
    const cart = await viewCart(user.id);
    const restaurant = cart?.restaurantId
      ? await getRestaurantById(cart.restaurantId).catch(() => null)
      : null;

    return NextResponse.json({
      success: true,
      cart: restaurant
        ? { ...cart, restaurantCity: restaurant.city }
        : cart,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "CART_LOOKUP_FAILED";

    if (message === "ACTIVE_CART_NOT_FOUND") {
      return NextResponse.json({
        success: true,
        cart: null,
      });
    }

    const resolved = resolveCartError(error, "CART_LOOKUP_FAILED");
    return NextResponse.json(
      { success: false, error: resolved.error },
      { status: resolved.status }
    );
  }
}

// POST /api/cart
// Add a dish to the authenticated user's cart.
export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { success: false, error: "INVALID_REQUEST" },
        { status: 400 }
      );
    }

    const cart = await addToCart(
      user.id,
      body as { dishId: string; quantity: number }
    );

    return NextResponse.json(
      {
        success: true,
        cart,
      },
      { status: 201 }
    );
  } catch (error) {
    const resolved = resolveCartError(error, "ADD_TO_CART_FAILED");
    return NextResponse.json(
      { success: false, error: resolved.error },
      { status: resolved.status }
    );
  }
}

// PATCH /api/cart
// Update the quantity of a cart item.
export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { success: false, error: "INVALID_REQUEST" },
        { status: 400 }
      );
    }

    const cart = await updateCartItem(
      user.id,
      body as { dishId: string; quantity: number }
    );

    return NextResponse.json({
      success: true,
      cart,
    });
  } catch (error) {
    const resolved = resolveCartError(error, "CART_UPDATE_FAILED");
    return NextResponse.json(
      { success: false, error: resolved.error },
      { status: resolved.status }
    );
  }
}

// DELETE /api/cart?dishId=D0001
// Remove a dish from the authenticated user's active cart.
export async function DELETE(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const dishId = searchParams.get("dishId");

    if (!dishId || !dishIdSchema.safeParse(dishId).success) {
      return NextResponse.json(
        { success: false, error: "DISH_ID_REQUIRED" },
        { status: 400 }
      );
    }

    const cart = await removeFromCart(user.id, dishId);

    return NextResponse.json({
      success: true,
      cart,
    });
  } catch (error) {
    const resolved = resolveCartError(error, "CART_REMOVE_FAILED");
    return NextResponse.json(
      { success: false, error: resolved.error },
      { status: resolved.status }
    );
  }
}
