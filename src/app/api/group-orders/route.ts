import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireUser } from "@/lib/domain/auth.service";
import {
  createGroupOrder,
  listMyGroupOrders,
} from "@/lib/domain/group-order.service";

export async function GET() {
  try {
    const user = await requireUser();
    const groups = await listMyGroupOrders(user.id);
    return NextResponse.json({ success: true, groupOrders: groups });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "GROUP_ORDER_LOOKUP_FAILED";
    const status =
      msg === "AUTHENTICATION_REQUIRED"
        ? 401
        : msg === "GROUP_ORDERS_UNAVAILABLE"
          ? 503
          : 500;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { success: false, error: "INVALID_REQUEST" },
        { status: 400 }
      );
    }
    const groupOrder = await createGroupOrder(
      user.id,
      body as Parameters<typeof createGroupOrder>[1]
    );
    return NextResponse.json({ success: true, groupOrder }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { success: false, error: "INVALID_REQUEST" },
        { status: 400 }
      );
    }
    const msg = error instanceof Error ? error.message : "GROUP_ORDER_CREATE_FAILED";
    const status =
      msg === "AUTHENTICATION_REQUIRED"
        ? 401
        : msg === "RESTAURANT_NOT_FOUND"
          ? 404
          : msg === "RESTAURANT_CLOSED"
            ? 400
            : msg === "GROUP_ORDERS_UNAVAILABLE"
              ? 503
              : 500;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}
