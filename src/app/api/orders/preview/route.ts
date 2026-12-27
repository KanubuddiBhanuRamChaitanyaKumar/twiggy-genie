
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/domain/auth.service";
import { previewOrder } from "@/lib/domain/order.service";
import { previewOrderSchema } from "@/lib/validation/schemas";

const CLIENT_ERROR_PREFIXES = [
  "ACTIVE_CART_NOT_FOUND",
  "CART_IS_EMPTY",
  "ADDRESS_ID_REQUIRED",
  "DELIVERY_ADDRESS_NOT_FOUND",
  "RESTAURANT_NOT_FOUND",
  "RESTAURANT_CLOSED",
  "DELIVERY_CITY_MISMATCH",
  "CART_CONTAINS_UNAVAILABLE_DISH",
  "DISH_NOT_IN_CART_RESTAURANT",
  "PROFILE_NOT_FOUND",
  "DIET_VIOLATION",
  "JAIN_DIET_VIOLATION",
  "ALLERGEN_VIOLATION",
  "INVALID_DISH_PRICE",
  "PRICE_CHANGED",
] as const;

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => null);
    const parsed = previewOrderSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "ADDRESS_ID_REQUIRED" },
        { status: 400 }
      );
    }

    const result = await previewOrder(user.id, parsed.data.addressId);

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "ORDER_PREVIEW_FAILED";

    if (message === "AUTHENTICATION_REQUIRED") {
      return NextResponse.json(
        { success: false, error: "AUTHENTICATION_REQUIRED" },
        { status: 401 }
      );
    }

    const isClientError = CLIENT_ERROR_PREFIXES.some(
      (prefix) =>
        message === prefix ||
        message.startsWith(`${prefix}:`) ||
        message.startsWith(`${prefix} `)
    );

    if (isClientError) {
      return NextResponse.json(
        { success: false, error: message },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { success: false, error: "ORDER_PREVIEW_FAILED" },
      { status: 500 }
    );
  }
}
