import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { advanceDueOrders } from "@/lib/domain/order-simulator.service";

function isAuthorizedCronRequest(request: Request):
  | { ok: true }
  | { ok: false; status: 401 | 503; error: string } {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (!configuredSecret || configuredSecret.length < 16) {
    return { ok: false, status: 503, error: "SIMULATOR_CRON_NOT_CONFIGURED" };
  }

  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return { ok: false, status: 401, error: "AUTHENTICATION_REQUIRED" };
  }

  const provided = Buffer.from(authHeader.slice(7).trim(), "utf8");
  const expected = Buffer.from(configuredSecret, "utf8");

  if (
    provided.length !== expected.length ||
    !timingSafeEqual(provided, expected)
  ) {
    return { ok: false, status: 401, error: "AUTHENTICATION_REQUIRED" };
  }

  return { ok: true };
}

async function handleAdvance(request: Request) {
  const auth = isAuthorizedCronRequest(request);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const result = await advanceDueOrders({ limit: 50 });
    return NextResponse.json(
      { success: true, ...result },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: "ORDER_SIMULATOR_FAILED" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

/**
 * Authenticated internal sweep endpoint for scheduled cron execution
 * (e.g., Vercel Cron or external scheduler with `Authorization: Bearer <CRON_SECRET>`).
 * Fails closed: returns 503 if CRON_SECRET is unset/weak and 401 on invalid token.
 */
export async function POST(request: Request) {
  return handleAdvance(request);
}

export async function GET(request: Request) {
  return handleAdvance(request);
}
