import "server-only";

export const RECOVERY_MAX_AGE_SECONDS = 600;
const FUTURE_SKEW_SECONDS = 60;

type AmrEntry = {
  method?: unknown;
  timestamp?: unknown;
};

type JwtClaims = {
  sub?: unknown;
  amr?: unknown;
  exp?: unknown;
};

function decodeJwtPayload(token: string): JwtClaims | null {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) {
    return null;
  }

  try {
    const raw = Buffer.from(parts[1], "base64url").toString("utf8");
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as JwtClaims) : null;
  } catch {
    return null;
  }
}

/**
 * Checks whether a Supabase Auth access token (which MUST already be verified
 * via `supabase.auth.getUser(accessToken)`) belongs to `expectedUserId` and
 * carries a fresh `amr` entry with `method === "recovery"`.
 *
 * Ordinary login/signup/magiclink/OAuth callbacks never emit `method: "recovery"`.
 */
export function hasFreshRecoveryAmr(
  accessToken: string | null | undefined,
  expectedUserId: string | null | undefined,
  options?: { nowSeconds?: number; maxAgeSeconds?: number }
): boolean {
  if (!accessToken || !expectedUserId) {
    return false;
  }

  const claims = decodeJwtPayload(accessToken);
  if (!claims) {
    return false;
  }

  if (typeof claims.sub !== "string" || claims.sub !== expectedUserId) {
    return false;
  }

  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const maxAgeSeconds = options?.maxAgeSeconds ?? RECOVERY_MAX_AGE_SECONDS;

  if (typeof claims.exp === "number" && claims.exp <= nowSeconds) {
    return false;
  }

  if (!Array.isArray(claims.amr)) {
    return false;
  }

  return claims.amr.some((entry) => {
    if (!entry || typeof entry !== "object") return false;
    const { method, timestamp } = entry as AmrEntry;
    if (method !== "recovery") return false;
    if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) {
      return false;
    }
    const ageSeconds = nowSeconds - timestamp;
    return ageSeconds >= -FUTURE_SKEW_SECONDS && ageSeconds <= maxAgeSeconds;
  });
}
