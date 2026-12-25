import { NextResponse } from "next/server";
import { requireUser } from "@/lib/domain/auth.service";
import { getUserPreferenceMemory } from "@/lib/domain/preference-memory.service";

export async function GET() {
  try {
    const user = await requireUser();
    const memory = await getUserPreferenceMemory(user.id);
    return NextResponse.json(
      { success: true, memory },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "PREFERENCE_MEMORY_FAILED";
    if (message === "AUTHENTICATION_REQUIRED") {
      return NextResponse.json(
        { success: false, error: "AUTHENTICATION_REQUIRED" },
        { status: 401 }
      );
    }
    return NextResponse.json(
      { success: false, error: "PREFERENCE_MEMORY_FAILED" },
      { status: 500 }
    );
  }
}
