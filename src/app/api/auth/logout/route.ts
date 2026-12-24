
import { NextResponse } from "next/server";
import { signOut } from "@/lib/domain/auth.service";

export async function POST() {
  try {
    await signOut();

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { success: false, error: "LOGOUT_FAILED" },
      { status: 500 }
    );
  }
}
