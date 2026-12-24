
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/domain/auth.service";
import { trackOrder } from "@/lib/domain/order.service";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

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

    const result = await trackOrder(user.id, orderId);

    const supabase = getSupabaseAdmin();
    const { data: rawItems, error: itemsError } = await supabase
      .from("order_items")
      .select("id, dish_id, dish_name, quantity, unit_price")
      .eq("order_id", result.order.id)
      .order("created_at", { ascending: true });

    if (itemsError) {
      return NextResponse.json(
        { success: false, error: "ORDER_ITEMS_LOOKUP_FAILED" },
        { status: 500 }
      );
    }

    const items = (rawItems ?? []).map((row) => {
      const quantity = Number(row.quantity);
      const unitPrice = Number(row.unit_price);
      const lineTotal = Number((quantity * unitPrice).toFixed(2));

      return {
        id: row.id,
        dish_id: row.dish_id,
        dish_name: row.dish_name,
        quantity,
        unit_price: unitPrice,
        line_total: lineTotal,
      };
    });

    return NextResponse.json({
      success: true,
      ...result,
      items,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "ORDER_TRACKING_FAILED";

    return NextResponse.json(
      { success: false, error: message },
      { status: 400 }
    );
  }
}
