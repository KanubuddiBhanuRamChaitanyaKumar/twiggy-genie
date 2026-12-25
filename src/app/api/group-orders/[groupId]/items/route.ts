import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireUser } from "@/lib/domain/auth.service";
import { addGroupOrderItem } from "@/lib/domain/group-order.service";

interface RouteContext {
  params: Promise<{ groupId: string }>;
}

const CLIENT_PREFIXES = [
  "INVALID_GROUP_ORDER_ID",
  "GROUP_ORDER_CLOSED",
  "DISH_NOT_FOUND",
  "INVALID_DISH_PRICE",
  "CART_RESTAURANT_MISMATCH",
  "RESTAURANT_NOT_FOUND",
  "RESTAURANT_CLOSED",
  "PROFILE_NOT_FOUND",
  "DIET_VIOLATION",
  "JAIN_DIET_VIOLATION",
  "ALLERGEN_VIOLATION",
] as const;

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
    const groupOrder = await addGroupOrderItem(
      user.id,
      groupId,
      body as Parameters<typeof addGroupOrderItem>[2]
    );
    return NextResponse.json({ success: true, groupOrder });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { success: false, error: "INVALID_REQUEST" },
        { status: 400 }
      );
    }
    const msg = error instanceof Error ? error.message : "GROUP_ORDER_UPDATE_FAILED";
    if (msg === "AUTHENTICATION_REQUIRED") {
      return NextResponse.json({ success: false, error: msg }, { status: 401 });
    }
    if (msg === "GROUP_ORDER_FORBIDDEN") {
      return NextResponse.json({ success: false, error: msg }, { status: 403 });
    }
    if (msg === "GROUP_ORDER_NOT_FOUND") {
      return NextResponse.json({ success: false, error: msg }, { status: 404 });
    }
    if (msg === "GROUP_ORDERS_UNAVAILABLE") {
      return NextResponse.json({ success: false, error: msg }, { status: 503 });
    }
    if (CLIENT_PREFIXES.some((p) => msg.startsWith(p))) {
      return NextResponse.json({ success: false, error: msg }, { status: 400 });
    }
    return NextResponse.json(
      { success: false, error: "GROUP_ORDER_UPDATE_FAILED" },
      { status: 500 }
    );
  }
}
