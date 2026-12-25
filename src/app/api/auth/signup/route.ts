import { NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { signUp } from "@/lib/domain/auth.service";

const signupSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8).max(72),
  fullName: z.string().trim().min(2).max(100),
});

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const input = signupSchema.parse(body);

    const emailRedirectTo = new URL("/auth/callback", request.url).toString();

    const result = await signUp(
      input.email,
      input.password,
      input.fullName,
      emailRedirectTo
    );

    return NextResponse.json(
      {
        success: true,
        user: result.user
          ? { id: result.user.id, email: result.user.email }
          : null,
        emailConfirmationRequired: result.emailConfirmationRequired,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { success: false, error: "INVALID_REQUEST" },
        { status: 400 }
      );
    }

    const message =
      error instanceof Error ? error.message : "SIGNUP_FAILED";

    const safeError = /already registered/i.test(message)
      ? "SIGNUP_FAILED: already registered"
      : "SIGNUP_FAILED";

    return NextResponse.json(
      { success: false, error: safeError },
      { status: 400 }
    );
  }
}
