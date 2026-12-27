import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const forgotPasswordSchema = z.object({
  email: z.string().trim().email().max(254),
});

const GENERIC_SUCCESS_MESSAGE =
  "If an account exists for that email, a password reset link has been sent. Please check your inbox and spam folder.";

function getTrustedRecoveryRedirectUrl(request: NextRequest): string {
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  let origin = request.nextUrl.origin;

  if (configuredSiteUrl) {
    try {
      const parsed = new URL(configuredSiteUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        origin = parsed.origin;
      }
    } catch {
      // Fall back to verified request origin.
    }
  }

  return `${origin}/auth/callback?next=/reset-password`;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = forgotPasswordSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "INVALID_REQUEST" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const redirectTo = getTrustedRecoveryRedirectUrl(request);
    const supabase = await createClient();

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });

    if (error) {
      const msg = (error.message || "").toLowerCase();
      const status = (error as { status?: number }).status ?? 0;
      const code = (error as { code?: string }).code ?? "";

      if (
        status === 429 ||
        code === "over_email_send_rate_limit" ||
        /rate limit|too many/i.test(msg)
      ) {
        return NextResponse.json(
          { success: false, error: "PASSWORD_RESET_RATE_LIMITED" },
          { status: 429 }
        );
      }

      if (
        /smtp|error sending recovery email|email sending|mail server|unexpected_failure/i.test(
          `${code} ${msg}`
        ) ||
        status >= 500
      ) {
        return NextResponse.json(
          { success: false, error: "PASSWORD_RESET_EMAIL_UNAVAILABLE" },
          { status: 503 }
        );
      }

      if (error.name === "AuthRetryableFetchError" || /fetch|network/i.test(msg)) {
        return NextResponse.json(
          { success: false, error: "PASSWORD_RESET_NETWORK_ERROR" },
          { status: 503 }
        );
      }

      // Prevent account enumeration for user-not-found or similar auth errors.
      return NextResponse.json({
        success: true,
        message: GENERIC_SUCCESS_MESSAGE,
      });
    }

    return NextResponse.json({
      success: true,
      message: GENERIC_SUCCESS_MESSAGE,
    });
  } catch (error) {
    if (error instanceof TypeError && /fetch/i.test(error.message)) {
      return NextResponse.json(
        { success: false, error: "PASSWORD_RESET_NETWORK_ERROR" },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { success: false, error: "PASSWORD_RESET_FAILED" },
      { status: 500 }
    );
  }
}
