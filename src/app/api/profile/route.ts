
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import {
  getProfile,
  updateProfile,
} from "@/lib/domain/profile.service";
import { requireUser } from "@/lib/domain/auth.service";

export async function GET() {
  try {
    const user = await requireUser();
    const profile = await getProfile(user.id);

    return NextResponse.json({
      success: true,
      profile,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "PROFILE_LOOKUP_FAILED";

    const status =
      message === "AUTHENTICATION_REQUIRED" ? 401 : 500;

    return NextResponse.json(
      {
        success: false,
        error: status === 401 ? "AUTHENTICATION_REQUIRED" : "PROFILE_LOOKUP_FAILED",
      },
      { status }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { success: false, error: "INVALID_REQUEST" },
        { status: 400 }
      );
    }

    const profile = await updateProfile(
      user.id,
      body as Parameters<typeof updateProfile>[1]
    );

    return NextResponse.json({
      success: true,
      profile,
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { success: false, error: "INVALID_REQUEST" },
        { status: 400 }
      );
    }

    const message =
      error instanceof Error ? error.message : "PROFILE_UPDATE_FAILED";

    const status =
      message === "AUTHENTICATION_REQUIRED" ? 401 : 500;

    return NextResponse.json(
      {
        success: false,
        error: status === 401 ? "AUTHENTICATION_REQUIRED" : "PROFILE_UPDATE_FAILED",
      },
      { status }
    );
  }
}
