import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserFromRequest } from "@/lib/domain/auth.service";
import { approveOrderCancellation } from "@/lib/domain/approval.service";

interface RouteContext {
  params: Promise<{ orderId: string }>;
}

const approveCancelBodySchema = z.object({
  reason: z.string().trim().max(250).optional(),
});

/**
 * Cookie-authenticated human approval endpoint for order cancellation.
 * Produces a short-lived, single-use approvalId required by direct MCP
 * `cancel_order` calls.
 */
export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireUserFromRequest(request);
    const { orderId } = await context.params;

    const idCheck = z.string().uuid().safeParse(orderId);
    if (!idCheck.success) {
      return NextResponse.json(
        { success: false, error: "INVALID_ORDER_ID" },
        { status: 400 }
      );
    }

    const rawBody = await request.json().catch(() => ({}));
    const parsedBody = approveCancelBodySchema.safeParse(rawBody ?? {});
    if (!parsedBody.success) {
      return NextResponse.json(
        { success: false, error: "INVALID_CANCELLATION_REASON" },
        { status: 400 }
      );
    }

    const result = await approveOrderCancellation(
      user.id,
      idCheck.data,
      parsedBody.data.reason
    );

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "CANCELLATION_APPROVAL_FAILED";

    const status = message === "AUTHENTICATION_REQUIRED"
      ? 401
      : message === "ORDER_NOT_FOUND"
        ? 404
        : message === "ORDER_CANCELLATION_APPROVAL_UNAVAILABLE"
          ? 503
          : message === "CANCELLATION_APPROVAL_FAILED"
            ? 500
            : 400;

    return NextResponse.json({ success: false, error: message }, { status });
  }
}
