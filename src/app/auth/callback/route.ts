import { NextResponse, type NextRequest } from "next/server";
import { hasFreshRecoveryAmr } from "@/lib/auth/recovery";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_NEXT_PATHS = new Set(["/", "/reset-password"]);

function getSafeNextPath(rawNext: string | null): string {
  if (!rawNext) return "/";
  const trimmed = rawNext.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\")
  ) {
    return "/";
  }
  return ALLOWED_NEXT_PATHS.has(trimmed) ? trimmed : "/";
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const nextPath = getSafeNextPath(request.nextUrl.searchParams.get("next"));
  const authError = request.nextUrl.searchParams.get("error");
  const wantsRecovery =
    nextPath === "/reset-password" ||
    request.nextUrl.searchParams.get("type") === "recovery";

  if (authError) {
    if (wantsRecovery) {
      return NextResponse.redirect(
        new URL("/reset-password?error=invalid_or_expired", request.url)
      );
    }
    return NextResponse.redirect(
      new URL("/?auth_error=confirmation_failed", request.url)
    );
  }

  if (!code) {
    if (wantsRecovery) {
      return NextResponse.redirect(
        new URL("/reset-password?error=invalid_or_expired", request.url)
      );
    }
    return NextResponse.redirect(
      new URL("/?auth_error=missing_code", request.url)
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data?.session?.access_token) {
    console.error("AUTH_CALLBACK_FAILED");

    if (wantsRecovery) {
      return NextResponse.redirect(
        new URL("/reset-password?error=invalid_or_expired", request.url)
      );
    }

    return NextResponse.redirect(
      new URL("/?auth_error=confirmation_failed", request.url)
    );
  }

  // Server-verify the issued access token and check its Supabase-signed AMR
  // claims rather than trusting caller-controlled `next` or `type` query params.
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser(data.session.access_token);

  if (userError || !user) {
    console.error("AUTH_CALLBACK_USER_VERIFY_FAILED");
    if (wantsRecovery) {
      return NextResponse.redirect(
        new URL("/reset-password?error=invalid_or_expired", request.url)
      );
    }
    return NextResponse.redirect(
      new URL("/?auth_error=confirmation_failed", request.url)
    );
  }

  const isGenuineRecovery = hasFreshRecoveryAmr(
    data.session.access_token,
    user.id
  );

  if (wantsRecovery && !isGenuineRecovery) {
    // Ordinary signup/login/magiclink callbacks with ?next=/reset-password must
    // NEVER establish password-recovery authorization.
    await supabase.auth.signOut().catch(() => {});
    return NextResponse.redirect(
      new URL("/reset-password?error=invalid_or_expired", request.url)
    );
  }

  const targetPath = isGenuineRecovery ? "/reset-password" : nextPath;
  return NextResponse.redirect(new URL(targetPath, request.url));
}
