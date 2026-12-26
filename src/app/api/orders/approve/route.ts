
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserFromRequest } from "@/lib/domain/auth.service";
import { approveOrderConfirmation } from "@/lib/domain/approval.service";

const approvalSchema = z.object({
  confirmationId: z.string().uuid(),
});

const CLIENT_ERRORS = new Set([
  "INVALID_CONFIRMATION_ID",
  "CONFIRMATION_NOT_FOUND",
  "CONFIRMATION_EXPIRED",
  "CONFIRMATION_ALREADY_USED",
]);

export async function POST(request: Request) {
  try {
    const user = await requireUserFromRequest(request);
    const body = await request.json().catch(() => null);
    const parsed = approvalSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "INVALID_CONFIRMATION_ID" },
        { status: 400 }
      );
    }

    const result = await approveOrderConfirmation(
      user.id,
      parsed.data.confirmationId
    );

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "APPROVAL_FAILED";

    if (message === "AUTHENTICATION_REQUIRED") {
      return NextResponse.json(
        { success: false, error: "AUTHENTICATION_REQUIRED" },
        { status: 401 }
      );
    }

    if (CLIENT_ERRORS.has(message)) {
      return NextResponse.json(
        { success: false, error: message },
        { status: message === "CONFIRMATION_NOT_FOUND" ? 404 : 400 }
      );
    }

    return NextResponse.json(
      { success: false, error: "APPROVAL_FAILED" },
      { status: 500 }
    );
  }
}
