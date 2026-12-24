
import { NextResponse } from "next/server";
import { z } from "zod";
import { signIn } from "@/lib/domain/auth.service";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(72),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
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
    const message =
      error instanceof Error ? error.message : "LOGIN_FAILED";

    return NextResponse.json(
      { success: false, error: message },
      { status: 400 }
    );
  }
}
