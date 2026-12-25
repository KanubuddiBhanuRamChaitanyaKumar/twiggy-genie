import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/domain/auth.service";
import { getContextualSuggestions } from "@/lib/domain/context-suggestions.service";
import { citySchema } from "@/lib/validation/schemas";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const cityCheck = citySchema.safeParse(searchParams.get("city") || "Bengaluru");
    if (!cityCheck.success) {
      return NextResponse.json(
        { success: false, error: "INVALID_CITY" },
        { status: 400 }
      );
    }
    const user = await getCurrentUser().catch(() => null);
    const result = await getContextualSuggestions({
      city: cityCheck.data,
      userId: user?.id ?? null,
    });
    return NextResponse.json(
      { success: true, ...result },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: "CONTEXT_SUGGESTIONS_FAILED" },
      { status: 500 }
    );
  }
}
