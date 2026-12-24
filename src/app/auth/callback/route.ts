import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(
      new URL("/?auth_error=missing_code", request.url)
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    console.error("AUTH_CALLBACK_FAILED:", error.message);

    return NextResponse.redirect(
      new URL("/?auth_error=confirmation_failed", request.url)
    );
  }

  return NextResponse.redirect(new URL("/", request.url));
}
