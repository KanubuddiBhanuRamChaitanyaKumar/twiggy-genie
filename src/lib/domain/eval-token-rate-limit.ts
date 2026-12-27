import "server-only";

import { createHash } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export interface EvalTokenRateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  source: "database" | "memory";
}

export class EvalTokenRateLimitUnavailableError extends Error {
  constructor() {
    super("EVAL_TOKEN_RATE_LIMIT_UNAVAILABLE");
    this.name = "EvalTokenRateLimitUnavailableError";
  }
}

const RATE_LIMIT_RPC = "consume_eval_token_rate_limit";
const WINDOW_MS = 60_000;
const GLOBAL_WINDOW_MS = 60 * 60_000;
const MAX_PER_IP_PER_MINUTE = 30;
const MAX_GLOBAL_PER_HOUR = 120;
const MAX_TRACKED_IPS = 1000;

interface Counter {
  windowStart: number;
  count: number;
}

const ipCounters = new Map<string, Counter>();
let globalCounter: Counter = { windowStart: 0, count: 0 };

function hashClientKey(clientKey: string): string {
  return createHash("sha256").update(clientKey).digest("hex").slice(0, 32);
}

function getRetryAfterSeconds(windowStart: number, windowMs: number, now: number): number {
  return Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000));
}

function pruneExpiredIps(now: number): void {
  for (const [key, counter] of ipCounters) {
    if (now - counter.windowStart >= WINDOW_MS) {
      ipCounters.delete(key);
    }
  }
  while (ipCounters.size >= MAX_TRACKED_IPS) {
    const oldestKey = ipCounters.keys().next().value;
    if (oldestKey === undefined) break;
    ipCounters.delete(oldestKey);
  }
}

export function extractClientKey(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "unknown";
}

function consumeInMemory(clientKey: string, now = Date.now()): EvalTokenRateLimitResult {
  if (now - globalCounter.windowStart >= GLOBAL_WINDOW_MS) {
    globalCounter = { windowStart: now, count: 0 };
  }

  let ipEntry = ipCounters.get(clientKey);
  if (!ipEntry || now - ipEntry.windowStart >= WINDOW_MS) {
    pruneExpiredIps(now);
    ipEntry = { windowStart: now, count: 0 };
    ipCounters.set(clientKey, ipEntry);
  }

  if (ipEntry.count >= MAX_PER_IP_PER_MINUTE || globalCounter.count >= MAX_GLOBAL_PER_HOUR) {
    const ipRetry =
      ipEntry.count >= MAX_PER_IP_PER_MINUTE
        ? getRetryAfterSeconds(ipEntry.windowStart, WINDOW_MS, now)
        : 0;
    const globalRetry =
      globalCounter.count >= MAX_GLOBAL_PER_HOUR
        ? getRetryAfterSeconds(globalCounter.windowStart, GLOBAL_WINDOW_MS, now)
        : 0;
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, ipRetry, globalRetry),
      source: "memory",
    };
  }

  ipEntry.count += 1;
  globalCounter.count += 1;

  return {
    allowed: true,
    retryAfterSeconds: 0,
    source: "memory",
  };
}

function isMissingRpcError(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? "";
  const message = error.message ?? "";
  return (
    code === "PGRST202" ||
    code === "42883" ||
    message.includes("Could not find the function")
  );
}

function parseRpcResult(data: unknown): EvalTokenRateLimitResult {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== "object") {
    throw new EvalTokenRateLimitUnavailableError();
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
    throw new EvalTokenRateLimitUnavailableError();
  }
  return {
    allowed,
    retryAfterSeconds: allowed
      ? 0
      : Math.max(1, Math.min(3600, Math.floor(retryAfterSeconds))),
    source: "database",
  };
}

/**
 * Persistent cross-instance rate limiter for POST /api/eval/token backed by
 * `public.consume_eval_token_rate_limit(p_client_key)` (stores only a SHA-256
 * prefix of the client IP). Falls back cleanly to the bounded per-instance
 * in-memory limiter when the migration has not yet been applied (PGRST202/42883).
 */
export async function consumeEvalTokenRateLimit(
  clientKey: string,
  now = Date.now()
): Promise<EvalTokenRateLimitResult> {
  const hashedKey = hashClientKey(clientKey);
  try {
    const admin = getSupabaseAdmin();
    if (typeof admin.rpc === "function") {
      const { data, error } = await admin.rpc(RATE_LIMIT_RPC, {
        p_client_key: hashedKey,
      });

      if (!error) {
        return parseRpcResult(data);
      }

      if (!isMissingRpcError(error)) {
        throw new EvalTokenRateLimitUnavailableError();
      }
    }
  } catch (err) {
    if (err instanceof EvalTokenRateLimitUnavailableError) {
      throw err;
    }
    // Missing env / client init falls back only if DB check isn't available yet;
    // route handler still checks credentials immediately afterwards.
  }

  return consumeInMemory(hashedKey, now);
}

/** Clears in-memory counters (used by unit tests). */
export function resetEvalTokenRateLimitState(): void {
  ipCounters.clear();
  globalCounter = { windowStart: 0, count: 0 };
}
