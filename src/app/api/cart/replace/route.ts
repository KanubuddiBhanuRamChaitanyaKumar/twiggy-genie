import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { replaceCart } from "@/lib/domain/cart.service";
import { requireUser } from "@/lib/domain/auth.service";

const CLIENT_ERROR_PREFIXES = [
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

// POST /api/cart/replace
// Atomically clear the authenticated user's active cart items and insert the
// selected dish from the target restaurant.
export async function POST(request: Request) {
  try {
    const user = await requireUser();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "INVALID_REQUEST" },
        { status: 400 }
      );
    }

    const cart = await replaceCart(
      user.id,
      body as { dishId: string; quantity: number }
    );

    return NextResponse.json({
      success: true,
      cart,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "CART_REPLACE_FAILED";

    if (message === "AUTHENTICATION_REQUIRED") {
      return NextResponse.json(
        { success: false, error: message },
        { status: 401 }
      );
    }

    if (error instanceof ZodError) {
      return NextResponse.json(
        { success: false, error: "INVALID_REQUEST" },
        { status: 400 }
      );
    }

    const isKnownClientError = CLIENT_ERROR_PREFIXES.some((prefix) =>
      message.startsWith(prefix)
    );

    if (isKnownClientError) {
      return NextResponse.json(
        { success: false, error: message },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { success: false, error: "CART_REPLACE_FAILED" },
      { status: 500 }
    );
  }
}
