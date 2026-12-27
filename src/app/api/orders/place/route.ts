
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/domain/auth.service";
import { placeOrder } from "@/lib/domain/order.service";
import { placeOrderSchema } from "@/lib/validation/schemas";

const CLIENT_ERRORS = new Set([
  "USER_APPROVAL_REQUIRED",
  "CONFIRMATION_NOT_FOUND",
  "CONFIRMATION_EXPIRED",
  "CONFIRMATION_ALREADY_USED",
  "INVALID_CONFIRMATION_ID",
  "CART_IS_EMPTY",
  "RESTAURANT_CLOSED",
  "DELIVERY_CITY_MISMATCH",
  "DIET_VIOLATION",
  "JAIN_DIET_VIOLATION",
  "ALLERGEN_VIOLATION",
  "PRICE_CHANGED",
  "INVALID_DISH_PRICE",
]);

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => null);
    const parsed = placeOrderSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "INVALID_CONFIRMATION_ID" },
        { status: 400 }
      );
    }

    const result = await placeOrder(user.id, {
      confirmationId: parsed.data.confirmationId,
    });

    return NextResponse.json({
      success: true,
      order: result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "ORDER_PLACEMENT_FAILED";

    if (message === "AUTHENTICATION_REQUIRED") {
      return NextResponse.json(
        { success: false, error: "AUTHENTICATION_REQUIRED" },
        { status: 401 }
      );
    }

    if (CLIENT_ERRORS.has(message)) {
      return NextResponse.json(
        { success: false, error: message },
        { status: message === "CONFIRMATION_NOT_FOUND" ? 404 : 400 }
      );
    }

    return NextResponse.json(
      { success: false, error: "ORDER_PLACEMENT_FAILED" },
      { status: 500 }
    );
  }
}
