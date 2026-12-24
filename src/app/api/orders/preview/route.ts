
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/domain/auth.service";
import { previewOrder } from "@/lib/domain/order.service";
import { previewOrderSchema } from "@/lib/validation/schemas";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => null);
    const parsed = previewOrderSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "ADDRESS_ID_REQUIRED" },
        { status: 400 }
      );
    }

    const result = await previewOrder(user.id, parsed.data.addressId);

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "ORDER_PREVIEW_FAILED";

    return NextResponse.json(
      { success: false, error: message },
      { status: 400 }
    );
  }
}
