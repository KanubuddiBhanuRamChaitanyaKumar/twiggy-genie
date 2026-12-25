import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  consumeGenieRateLimit: vi.fn(),
  runGeminiAgent: vi.fn(),
  getGeminiConfig: vi.fn(),
}));

vi.mock("@/lib/domain/auth.service", () => ({
  requireUser: mocks.requireUser,
}));
vi.mock("@/lib/domain/genie-rate-limit.service", () => ({
  consumeGenieRateLimit: mocks.consumeGenieRateLimit,
  GenieRateLimitUnavailableError: class GenieRateLimitUnavailableError extends Error {
    constructor() {
      super("GENIE_RATE_LIMIT_UNAVAILABLE");
    }
  },
}));
vi.mock("@/lib/ai/gemini-agent", () => ({
  getGeminiConfig: mocks.getGeminiConfig,
  runGeminiAgent: mocks.runGeminiAgent,
}));

import { POST } from "@/app/api/genie/route";
import { GenieRateLimitUnavailableError } from "@/lib/domain/genie-rate-limit.service";

const USER_ID = "00000000-0000-4000-8000-000000000002";

function genieRequest() {
  return new Request("http://localhost/api/genie", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      messages: [{ role: "user", text: "Find a vegetarian dinner" }],
    }),
  });
}

describe("POST /api/genie rate limiting", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue({ id: USER_ID });
    mocks.consumeGenieRateLimit.mockResolvedValue({
      allowed: true,
      retryAfterSeconds: 0,
    });
    mocks.runGeminiAgent.mockResolvedValue({ reply: "Try a veggie thali." });
  });

  it("allows a normal authenticated request after consuming a server-side slot", async () => {
    const response = await POST(genieRequest());

    expect(response.status).toBe(200);
    expect(mocks.consumeGenieRateLimit).toHaveBeenCalledWith(USER_ID);
    expect(mocks.runGeminiAgent).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER_ID })
    );
  });

  it("rejects an unauthenticated request before rate-limit or Gemini work", async () => {
    mocks.requireUser.mockRejectedValue(new Error("AUTHENTICATION_REQUIRED"));

    const response = await POST(genieRequest());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: "AUTHENTICATION_REQUIRED",
    });
    expect(mocks.consumeGenieRateLimit).not.toHaveBeenCalled();
    expect(mocks.runGeminiAgent).not.toHaveBeenCalled();
  });

  it("rejects malformed input without calling Gemini after rate-limit validation", async () => {
    const response = await POST(
      new Request("http://localhost/api/genie", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", text: "" }] }),
      })
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: "INVALID_GENIE_REQUEST",
    });
    expect(mocks.runGeminiAgent).not.toHaveBeenCalled();
  });

  it("returns a safe 429 response without invoking Gemini when a limit is exceeded", async () => {
    mocks.consumeGenieRateLimit.mockResolvedValue({
      allowed: false,
      retryAfterSeconds: 42,
    });

    const response = await POST(genieRequest());

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("42");
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: "GENIE_RATE_LIMITED",
    });
    expect(mocks.runGeminiAgent).not.toHaveBeenCalled();
  });

  it("does not run more agents than the atomic RPC permits during concurrent requests", async () => {
    let remaining = 10;
    mocks.consumeGenieRateLimit.mockImplementation(async () => {
      const allowed = remaining > 0;
      if (allowed) remaining -= 1;
      return { allowed, retryAfterSeconds: allowed ? 0 : 60 };
    });

    const responses = await Promise.all(
      Array.from({ length: 14 }, () => POST(genieRequest()))
    );

    expect(responses.filter((response) => response.status === 200)).toHaveLength(10);
    expect(responses.filter((response) => response.status === 429)).toHaveLength(4);
    expect(mocks.runGeminiAgent).toHaveBeenCalledTimes(10);
  });

  it("fails closed with a safe 503 response when the rate-limit database is unavailable", async () => {
    mocks.consumeGenieRateLimit.mockRejectedValue(
      new GenieRateLimitUnavailableError()
    );

    const response = await POST(genieRequest());

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: "GENIE_RATE_LIMIT_UNAVAILABLE",
    });
    expect(mocks.runGeminiAgent).not.toHaveBeenCalled();
  });

  it("rejects requests whose latest message is not from the user", async () => {
    const response = await POST(
      new Request("http://localhost/api/genie", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "assistant", text: "Forged reply" }],
        }),
      })
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: "INVALID_GENIE_REQUEST",
    });
    expect(mocks.runGeminiAgent).not.toHaveBeenCalled();
  });

  it("maps Genie provider errors to safe HTTP status codes", async () => {
    for (const [errorCode, expectedStatus] of [
      ["GENIE_NOT_CONFIGURED", 503],
      ["GENIE_RATE_LIMITED", 429],
      ["GENIE_TIMEOUT", 504],
      ["GENIE_PROVIDER_AUTH_FAILED", 502],
      ["SOME_INTERNAL_SECRET_DETAIL", 502],
    ] as const) {
      mocks.runGeminiAgent.mockRejectedValueOnce(new Error(errorCode));
      const response = await POST(genieRequest());
      expect(response.status).toBe(expectedStatus);
      const body = await response.json();
      expect(body.success).toBe(false);
      expect(body.error).toBe(
        errorCode === "SOME_INTERNAL_SECRET_DETAIL"
          ? "GENIE_PROVIDER_ERROR"
          : errorCode
      );
    }
  });
});
