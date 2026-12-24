
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/domain/auth.service";
import { approveOrderConfirmation } from "@/lib/domain/approval.service";

const approvalSchema = z.object({
  confirmationId: z.string().uuid(),
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const parsed = approvalSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_CONFIRMATION_ID" },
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

    const status = message.includes("AUTHENTICATION_REQUIRED")
      ? 401
      : 400;

    return NextResponse.json(
      { error: message },
      { status }
    );
  }
}
