
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/domain/auth.service";
import { cancelOrder } from "@/lib/domain/order.service";
import { cancelOrderSchema } from "@/lib/validation/schemas";

interface RouteContext {
  params: Promise<{ orderId: string }>;
}

export async function POST(
  request: Request,
  context: RouteContext
) {
  try {
    const user = await requireUser();
    const { orderId } = await context.params;
    const rawBody = await request.json().catch(() => ({}));
    const parsed = cancelOrderSchema.safeParse({
      orderId,
      reason:
        rawBody && typeof rawBody === "object" && "reason" in rawBody
          ? rawBody.reason
          : undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "INVALID_CANCEL_REQUEST" },
        { status: 400 }
      );
    }

    // Cookie-authenticated web confirmation endpoint (called when the user
    // explicitly clicks "Confirm cancel" in the Twiggy Genie UI).
    const result = await cancelOrder(user.id, parsed.data.orderId);

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "ORDER_CANCELLATION_FAILED";

    if (message === "AUTHENTICATION_REQUIRED") {
      return NextResponse.json(
        { success: false, error: "AUTHENTICATION_REQUIRED" },
        { status: 401 }
      );
    }

    if (message === "ORDER_NOT_FOUND") {
      return NextResponse.json(
        { success: false, error: "ORDER_NOT_FOUND" },
        { status: 404 }
      );
    }

    if (message === "ORDER_NOT_CANCELLABLE" || message === "INVALID_ORDER_ID") {
      return NextResponse.json(
        { success: false, error: message },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { success: false, error: "ORDER_CANCELLATION_FAILED" },
      { status: 500 }
    );
  }
}
