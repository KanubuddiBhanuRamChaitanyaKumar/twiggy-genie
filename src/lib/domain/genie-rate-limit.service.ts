import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase/admin";

const RATE_LIMIT_RPC = "consume_genie_rate_limit";

export type GenieRateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
};

export class GenieRateLimitUnavailableError extends Error {
  constructor() {
    super("GENIE_RATE_LIMIT_UNAVAILABLE");
    this.name = "GenieRateLimitUnavailableError";
  }
}

function parseRateLimitResult(data: unknown): GenieRateLimitResult {
  const row = Array.isArray(data) ? data[0] : data;

  if (!row || typeof row !== "object") {
    throw new GenieRateLimitUnavailableError();
  }

  const { allowed, retry_after_seconds: retryAfterSeconds } = row as {
    allowed?: unknown;
    retry_after_seconds?: unknown;
  };

  if (
    typeof allowed !== "boolean" ||
    typeof retryAfterSeconds !== "number" ||
    !Number.isFinite(retryAfterSeconds)
  ) {
    throw new GenieRateLimitUnavailableError();
  }

  return {
    allowed,
    retryAfterSeconds: allowed
      ? 0
      : Math.max(1, Math.min(3600, Math.floor(retryAfterSeconds))),
  };
}

/**
 * Consumes one Genie request slot for an already-authenticated user. The
 * database RPC serializes calls per user, so this remains safe across server
 * instances and concurrent requests.
 */
export async function consumeGenieRateLimit(
  userId: string
): Promise<GenieRateLimitResult> {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const { data, error } = await getSupabaseAdmin().rpc(RATE_LIMIT_RPC, {
    p_user_id: userId,
  });

  if (error) {
    throw new GenieRateLimitUnavailableError();
  }

  return parseRateLimitResult(data);
}
