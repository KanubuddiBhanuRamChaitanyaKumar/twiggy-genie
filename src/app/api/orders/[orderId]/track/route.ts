
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/domain/auth.service";
import { getOrderItems, trackOrder } from "@/lib/domain/order.service";

interface RouteContext {
  params: Promise<{ orderId: string }>;
}

export async function GET(
  _request: Request,
  context: RouteContext
) {
  try {
    const user = await requireUser();
    const { orderId } = await context.params;

    const idCheck = z.string().uuid().safeParse(orderId);
    if (!idCheck.success) {
      return NextResponse.json(
        { success: false, error: "INVALID_ORDER_ID" },
        { status: 400 }
      );
    }

    const result = await trackOrder(user.id, idCheck.data);
    const items = await getOrderItems(user.id, result.order.id);

    return NextResponse.json({
      success: true,
      ...result,
      items,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "ORDER_TRACKING_FAILED";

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

    if (message === "INVALID_ORDER_ID") {
      return NextResponse.json(
        { success: false, error: "INVALID_ORDER_ID" },
        { status: 400 }
      );
    }

    const safeError =
      message === "ORDER_ITEMS_LOOKUP_FAILED"
        ? "ORDER_ITEMS_LOOKUP_FAILED"
        : "ORDER_TRACKING_FAILED";

    return NextResponse.json(
      { success: false, error: safeError },
      { status: 500 }
    );
  }
}
