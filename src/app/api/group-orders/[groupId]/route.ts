import { NextResponse } from "next/server";
import { requireUser } from "@/lib/domain/auth.service";
import { getGroupOrderView } from "@/lib/domain/group-order.service";

interface RouteContext {
  params: Promise<{ groupId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { groupId } = await context.params;
    const { searchParams } = new URL(request.url);
    const shareCode = searchParams.get("code");
    const groupOrder = await getGroupOrderView(user.id, groupId, shareCode);
    return NextResponse.json({ success: true, groupOrder });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "GROUP_ORDER_LOOKUP_FAILED";
    const status =
      msg === "AUTHENTICATION_REQUIRED"
        ? 401
        : msg === "INVALID_GROUP_ORDER_ID"
          ? 400
          : msg === "GROUP_ORDER_FORBIDDEN"
            ? 403
            : msg === "GROUP_ORDER_NOT_FOUND"
              ? 404
              : msg === "GROUP_ORDERS_UNAVAILABLE"
                ? 503
                : 500;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}
