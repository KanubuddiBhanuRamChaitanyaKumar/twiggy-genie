import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireUser } from "@/lib/domain/auth.service";
import { submitGroupOrder } from "@/lib/domain/group-order.service";

interface RouteContext {
  params: Promise<{ groupId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { groupId } = await context.params;
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { success: false, error: "INVALID_REQUEST" },
        { status: 400 }
      );
    }
    const groupOrder = await submitGroupOrder(
      user.id,
      groupId,
      body as Parameters<typeof submitGroupOrder>[2]
    );
    return NextResponse.json({ success: true, groupOrder });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { success: false, error: "INVALID_REQUEST" },
        { status: 400 }
      );
    }
    const msg = error instanceof Error ? error.message : "GROUP_ORDER_SUBMIT_FAILED";
    const status =
      msg === "AUTHENTICATION_REQUIRED"
        ? 401
        : msg === "GROUP_ORDER_FORBIDDEN" || msg === "GROUP_ORDER_OWNER_ONLY"
          ? 403
          : msg === "GROUP_ORDER_NOT_FOUND"
            ? 404
            : msg === "GROUP_ORDERS_UNAVAILABLE"
              ? 503
              : msg === "INVALID_GROUP_ORDER_ID" ||
                  msg === "GROUP_ORDER_CLOSED" ||
                  msg === "CART_IS_EMPTY" ||
                  msg === "GROUP_ORDER_SAFETY_CONFLICT"
                ? 400
                : 500;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}
