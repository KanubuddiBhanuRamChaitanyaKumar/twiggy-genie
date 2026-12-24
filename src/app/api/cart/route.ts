
import { NextResponse } from "next/server";
import { ZodError } from "zod";

import {
  addToCart,
  viewCart,
  updateCartItem,
  removeFromCart,
} from "@/lib/domain/cart.service";

import { requireUser } from "@/lib/domain/auth.service";

// GET /api/cart
// View the authenticated user's active cart.
export async function GET() {
  try {
    const user = await requireUser();
    const cart = await viewCart(user.id);

    return NextResponse.json({
      success: true,
      cart,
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

    const status =
      message === "AUTHENTICATION_REQUIRED" ? 401 : 500;

    return NextResponse.json(
      { success: false, error: message },
      { status }
    );
  }
}

// POST /api/cart
// Add a dish to the authenticated user's cart.
export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();

    const cart = await addToCart(user.id, body);

    return NextResponse.json(
      {
        success: true,
        cart,
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "ADD_TO_CART_FAILED";

    const status =
      message === "AUTHENTICATION_REQUIRED"
        ? 401
        : error instanceof ZodError
          ? 400
          : 400;

    return NextResponse.json(
      { success: false, error: message },
      { status }
    );
  }
}

// PATCH /api/cart
// Update the quantity of a cart item.
export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();

    const cart = await updateCartItem(user.id, body);

    return NextResponse.json({
      success: true,
      cart,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "CART_UPDATE_FAILED";

    const status =
      message === "AUTHENTICATION_REQUIRED"
        ? 401
        : error instanceof ZodError
          ? 400
          : 400;

    return NextResponse.json(
      { success: false, error: message },
      { status }
    );
  }
}

// DELETE /api/cart?dishId=D0001
// Remove a dish from the authenticated user's cart.
export async function DELETE(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const dishId = searchParams.get("dishId");

    if (!dishId) {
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
    const message =
      error instanceof Error ? error.message : "CART_REMOVE_FAILED";

    const status =
      message === "AUTHENTICATION_REQUIRED" ? 401 : 400;

    return NextResponse.json(
      { success: false, error: message },
      { status }
    );
  }
}
