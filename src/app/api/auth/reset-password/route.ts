import { NextResponse } from "next/server";
import { z } from "zod";
import { hasFreshRecoveryAmr } from "@/lib/auth/recovery";
import { createClient } from "@/lib/supabase/server";

const resetPasswordSchema = z
  .object({
    password: z.string().min(8).max(72),
    confirmPassword: z.string().min(8).max(72),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "PASSWORD_MISMATCH",
    path: ["confirmPassword"],
  });

/**
 * Verifies genuine Supabase recovery authorization on every request:
 *  1. Reads the active session access token.
 *  2. Cryptographically validates that exact token via `supabase.auth.getUser(token)`.
 *  3. Confirms the verified JWT belongs to `user.id` and carries a fresh
 *     `amr` entry with `method === "recovery"` (issued solely by Supabase's
 *     recovery flow, never by ordinary signup/login/magiclink callbacks).
 */
async function verifyGenuineRecoverySession() {
  const supabase = await createClient();
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  const accessToken = session?.access_token;
  if (sessionError || !accessToken) {
    return { valid: false as const, supabase: null };
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser(accessToken);

  if (userError || !user) {
    return { valid: false as const, supabase: null };
  }

  if (!hasFreshRecoveryAmr(accessToken, user.id)) {
    return { valid: false as const, supabase: null };
  }

  return { valid: true as const, supabase };
}

export async function GET() {
  try {
    const { valid } = await verifyGenuineRecoverySession();
    if (!valid) {
      return NextResponse.json(
        { valid: false, error: "INVALID_RECOVERY_SESSION" },
        { status: 401 }
      );
    }

    return NextResponse.json({ valid: true });
  } catch {
    return NextResponse.json(
      { valid: false, error: "INVALID_RECOVERY_SESSION" },
      { status: 401 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = resetPasswordSchema.safeParse(body);

    if (!parsed.success) {
      const mismatch = parsed.error.issues.some(
        (issue) => issue.message === "PASSWORD_MISMATCH"
      );
      return NextResponse.json(
        {
          success: false,
          error: mismatch ? "PASSWORD_MISMATCH" : "WEAK_PASSWORD",
        },
        { status: 400 }
      );
    }

    const { valid, supabase } = await verifyGenuineRecoverySession();
    if (!valid || !supabase) {
      return NextResponse.json(
        { success: false, error: "INVALID_RECOVERY_SESSION" },
        { status: 401 }
      );
    }

    const { error } = await supabase.auth.updateUser({
      password: parsed.data.password,
    });

    if (error) {
      const msg = (error.message || "").toLowerCase();
      const status = (error as { status?: number }).status ?? 0;

      if (status === 429 || /rate limit|too many/i.test(msg)) {
        return NextResponse.json(
          { success: false, error: "PASSWORD_RESET_RATE_LIMITED" },
          { status: 429 }
        );
      }

      if (/same password|different from the old/i.test(msg)) {
        return NextResponse.json(
          { success: false, error: "SAME_PASSWORD" },
          { status: 400 }
        );
      }

      if (status === 401 || /session|expired|invalid|jwt/i.test(msg)) {
        return NextResponse.json(
          { success: false, error: "INVALID_RECOVERY_SESSION" },
          { status: 401 }
        );
      }

      return NextResponse.json(
        { success: false, error: "PASSWORD_RESET_FAILED" },
        { status: 400 }
      );
    }

    // End the recovery session immediately so the user signs in fresh with the
    // updated password and the recovery token cannot be reused.
    await supabase.auth.signOut().catch(() => {});

    return NextResponse.json({
      success: true,
      message:
        "Your password has been updated. Please sign in with your new password.",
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
