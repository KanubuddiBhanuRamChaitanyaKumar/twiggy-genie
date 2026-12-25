import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => ({ rpc: mocks.rpc }),
}));

import {
  consumeGenieRateLimit,
  GenieRateLimitUnavailableError,
} from "@/lib/domain/genie-rate-limit.service";

const USER_ID = "00000000-0000-4000-8000-000000000001";

describe("Genie persistent rate-limit RPC adapter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses the authenticated user id and accepts a normal request", async () => {
    mocks.rpc.mockResolvedValue({
      data: [{ allowed: true, retry_after_seconds: 0 }],
      error: null,
    });

    await expect(consumeGenieRateLimit(USER_ID)).resolves.toEqual({
      allowed: true,
      retryAfterSeconds: 0,
    });
    expect(mocks.rpc).toHaveBeenCalledWith("consume_genie_rate_limit", {
      p_user_id: USER_ID,
    });
  });

  it("returns an exceeded-limit result without attempting to infer a user", async () => {
    mocks.rpc.mockResolvedValue({
      data: [{ allowed: false, retry_after_seconds: 42 }],
      error: null,
    });

    await expect(consumeGenieRateLimit(USER_ID)).resolves.toEqual({
      allowed: false,
      retryAfterSeconds: 42,
    });
  });

  it("preserves the atomic RPC decision under concurrent requests", async () => {
    let accepted = 0;

    mocks.rpc.mockImplementation(async () => {
      const allowed = accepted < 10;
      if (allowed) accepted += 1;

      return {
        data: [{ allowed, retry_after_seconds: allowed ? 0 : 60 }],
        error: null,
      };
    });

    const results = await Promise.all(
      Array.from({ length: 16 }, () => consumeGenieRateLimit(USER_ID))
    );

    expect(results.filter((result) => result.allowed)).toHaveLength(10);
    expect(results.filter((result) => !result.allowed)).toHaveLength(6);
    expect(mocks.rpc).toHaveBeenCalledTimes(16);
    expect(mocks.rpc.mock.calls.every(([, params]) => params.p_user_id === USER_ID)).toBe(
      true
    );
  });

  it("fails closed when the database RPC returns an error", async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { message: "database unavailable" },
    });

    await expect(consumeGenieRateLimit(USER_ID)).rejects.toBeInstanceOf(
      GenieRateLimitUnavailableError
    );
  });

  it("fails closed on malformed RPC payloads and clamps retryAfterSeconds", async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: [{ allowed: "yes", retry_after_seconds: 10 }],
      error: null,
    });
    await expect(consumeGenieRateLimit(USER_ID)).rejects.toBeInstanceOf(
      GenieRateLimitUnavailableError
    );

    mocks.rpc.mockResolvedValueOnce({
      data: [{ allowed: false, retry_after_seconds: 99999 }],
      error: null,
    });
    await expect(consumeGenieRateLimit(USER_ID)).resolves.toEqual({
      allowed: false,
      retryAfterSeconds: 3600,
    });

    mocks.rpc.mockResolvedValueOnce({
      data: [{ allowed: false, retry_after_seconds: 0 }],
      error: null,
    });
    await expect(consumeGenieRateLimit(USER_ID)).resolves.toEqual({
      allowed: false,
      retryAfterSeconds: 1,
    });
  });

  it("rejects an empty user id without calling the database RPC", async () => {
    await expect(consumeGenieRateLimit("")).rejects.toThrow(
      "AUTHENTICATION_REQUIRED"
    );
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
