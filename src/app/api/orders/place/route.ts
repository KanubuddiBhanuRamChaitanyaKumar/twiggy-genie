
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/domain/auth.service";
import { placeOrder } from "@/lib/domain/order.service";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();

    if (typeof body.confirmationId !== "string") {
      return NextResponse.json(
        { success: false, error: "CONFIRMATION_ID_REQUIRED" },
        { status: 400 }
      );
    }

    const result = await placeOrder(user.id, {
      confirmationId: body.confirmationId,
    });

    return NextResponse.json({
      success: true,
      order: result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "ORDER_PLACEMENT_FAILED";

    const status = message.includes("AUTHENTICATION_REQUIRED")
      ? 401
      : 400;

    return NextResponse.json(
      { success: false, error: message },
      { status }
    );
  }
}
