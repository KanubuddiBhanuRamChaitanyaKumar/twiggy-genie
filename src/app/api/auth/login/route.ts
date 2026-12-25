
import { NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { signIn } from "@/lib/domain/auth.service";

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8).max(72),
});

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const input = loginSchema.parse(body);

    const result = await signIn(input.email, input.password);

    return NextResponse.json({
      success: true,
      user: {
        id: result.user.id,
        email: result.user.email,
      },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { success: false, error: "INVALID_REQUEST" },
        { status: 400 }
      );
    }

    const message =
      error instanceof Error ? error.message : "LOGIN_FAILED";

    if (/invalid login credentials/i.test(message)) {
      return NextResponse.json(
        { success: false, error: "LOGIN_FAILED: Invalid login credentials" },
        { status: 401 }
      );
    }

    if (/email not confirmed/i.test(message)) {
      return NextResponse.json(
        { success: false, error: "LOGIN_FAILED: Email not confirmed" },
        { status: 401 }
      );
    }

    return NextResponse.json(
      { success: false, error: "LOGIN_FAILED" },
      { status: 400 }
    );
  }
}
