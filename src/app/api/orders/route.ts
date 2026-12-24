import { NextResponse } from "next/server";
import { requireUser } from "@/lib/domain/auth.service";
import { listOrders } from "@/lib/domain/order.service";

export async function GET() {
  try {
    const user = await requireUser();
    const orders = await listOrders(user.id);

    return NextResponse.json({
      success: true,
      orders,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "ORDER_HISTORY_FAILED";

    return NextResponse.json(
      { success: false, error: message },
      { status: 400 }
    );
  }
}
