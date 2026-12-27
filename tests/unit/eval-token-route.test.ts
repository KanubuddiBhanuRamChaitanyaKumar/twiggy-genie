import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createUser: vi.fn(),
  deleteUser: vi.fn(),
  getUser: vi.fn(),
  from: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  updateEq: vi.fn(),
  rpc: vi.fn(),
  signInWithPassword: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => ({
    auth: {
      admin: {
        createUser: mocks.createUser,
        deleteUser: mocks.deleteUser,
      },
      getUser: mocks.getUser,
    },
    from: mocks.from,
    rpc: mocks.rpc,
  }),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: mocks.createClient,
}));
vi.mock("@/lib/mcp/server", () => ({
  createMcpServer: () => ({
    connect: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  }),
}));

import { POST as evalTokenPOST } from "@/app/api/eval/token/route";
import { GET as mcpGET } from "@/app/mcp/route";
import { resetEvalTokenRateLimitState } from "@/lib/domain/eval-token-rate-limit";

const CREATED_USER_ID = "00000000-0000-4000-8000-00000000abcd";
const ISSUED_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJldmFsIn0.sig";

function makeJsonRequest(body: unknown, ip = "203.0.113.10"): Request {
  return new Request("http://localhost/api/eval/token", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/eval/token", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    resetEvalTokenRateLimitState();

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "pub-test-key";
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "svc-secret-must-never-leak";

    mocks.createUser.mockResolvedValue({
      data: { user: { id: CREATED_USER_ID } },
      error: null,
    });
    mocks.deleteUser.mockResolvedValue({ data: null, error: null });
    mocks.insert.mockResolvedValue({ error: null });
    mocks.updateEq.mockResolvedValue({ error: null });
    mocks.update.mockReturnValue({ eq: mocks.updateEq });
    mocks.from.mockReturnValue({
      insert: mocks.insert,
      update: mocks.update,
    });
    // Simulate RPC not yet applied so the in-memory limiter tests run deterministically,
    // while dedicated tests below verify DB-backed 429 and 503 paths.
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: "PGRST202", message: "function not found" },
    });
    mocks.signInWithPassword.mockResolvedValue({
      data: { session: { access_token: ISSUED_JWT } },
      error: null,
    });
    mocks.createClient.mockReturnValue({
      auth: { signInWithPassword: mocks.signInWithPassword },
    });
    mocks.getUser.mockImplementation(async (token: string) =>
      token === ISSUED_JWT
        ? { data: { user: { id: CREATED_USER_ID } }, error: null }
        : { data: { user: null }, error: { message: "invalid token" } }
    );
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it.each([
    ["veg", []],
    ["jain", []],
    ["eggetarian", []],
    ["nonveg", []],
    ["veg", ["peanut", "dairy", "peanut"]],
  ] as const)(
    "creates a fresh user, persists %s profile, and returns a Bearer token accepted by /mcp",
    async (diet, allergens) => {
      const res = await evalTokenPOST(
        makeJsonRequest({
          profile: {
            diet,
            allergens: [...allergens],
            city: "Hyderabad",
            budget: 500,
          },
        })
      );

      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-store");
      const json = (await res.json()) as { token: string };
      expect(json).toEqual({ token: ISSUED_JWT });

      // Unique synthetic identity, never exposing password/service role.
      const createArgs = mocks.createUser.mock.calls[0][0];
      expect(createArgs.email).toMatch(/^eval-[0-9a-f-]+@eval\.twiggy-genie\.local$/);
      expect(createArgs.email_confirm).toBe(true);
      expect(typeof createArgs.password).toBe("string");
      expect(JSON.stringify(json)).not.toContain(createArgs.password);
      expect(JSON.stringify(json)).not.toContain("svc-secret-must-never-leak");

      // Strict insert (never upsert) with deduplicated allergens + synthetic default address.
      expect(mocks.from).toHaveBeenCalledWith("profiles");
      expect(mocks.from).toHaveBeenCalledWith("addresses");
      expect(mocks.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          id: CREATED_USER_ID,
          diet,
          allergens: Array.from(new Set(allergens)),
          default_budget: 500,
          preferred_city: "Hyderabad",
        })
      );
      expect(mocks.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: CREATED_USER_ID,
          city: "Hyderabad",
          is_default: true,
        })
      );

      // Token passes /mcp Bearer auth (authenticated GET returns 405, not 401).
      const mcpReq = new Request("http://localhost/mcp", {
        method: "GET",
        headers: { Authorization: `Bearer ${json.token}` },
      });
      const mcpRes = await mcpGET(mcpReq as never);
      expect(mcpRes.status).toBe(405);
      expect(mocks.getUser).toHaveBeenCalledWith(ISSUED_JWT);
    }
  );

  it("rejects missing profile, arbitrary userId injection, and invalid JSON", async () => {
    const missing = await evalTokenPOST(makeJsonRequest({}));
    expect(missing.status).toBe(400);

    const injected = await evalTokenPOST(
      makeJsonRequest({
        userId: "other-user",
        profile: {
          diet: "veg",
          allergens: [],
          city: "Hyderabad",
          budget: 500,
        },
      })
    );
    expect(injected.status).toBe(400);

    const badJson = await evalTokenPOST(
      new Request("http://localhost/api/eval/token", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{not-json",
      })
    );
    expect(badJson.status).toBe(400);
    expect(mocks.createUser).not.toHaveBeenCalled();
  });

  it("rejects invalid diet, allergen, missing/long city, and invalid/negative/NaN/Infinity budgets", async () => {
    const invalidBodies: unknown[] = [
      { profile: { diet: "keto", allergens: [], city: "Hyderabad", budget: 500 } },
      { profile: { diet: "veg", allergens: ["msg"], city: "Hyderabad", budget: 500 } },
      { profile: { diet: "veg", allergens: [], city: "", budget: 500 } },
      { profile: { diet: "veg", allergens: [], city: "A".repeat(61), budget: 500 } },
      { profile: { diet: "veg", allergens: [], city: "Hyderabad", budget: "500" } },
      { profile: { diet: "veg", allergens: [], city: "Hyderabad", budget: 0 } },
      { profile: { diet: "veg", allergens: [], city: "Hyderabad", budget: -100 } },
      { profile: { diet: "veg", allergens: [], city: "Hyderabad", budget: 1_000_000 } },
    ];

    for (const body of invalidBodies) {
      const res = await evalTokenPOST(makeJsonRequest(body));
      expect(res.status).toBe(400);
    }

    // Explicitly test NaN and Infinity (which JSON.stringify serializes as null).
    for (const rawBudget of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const req = {
        headers: new Headers({ "x-forwarded-for": "203.0.113.10" }),
        json: async () => ({
          profile: {
            diet: "veg",
            allergens: [],
            city: "Hyderabad",
            budget: rawBudget,
          },
        }),
      } as unknown as Request;
      const res = await evalTokenPOST(req);
      expect(res.status).toBe(400);
    }

    expect(mocks.createUser).not.toHaveBeenCalled();
  });

  it("sanitizes Supabase user creation, profile persistence, and token generation failures with cleanup", async () => {
    mocks.createUser.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "secret internal auth error" },
    });
    const rCreate = await evalTokenPOST(
      makeJsonRequest({
        profile: { diet: "veg", allergens: [], city: "Hyderabad", budget: 500 },
      })
    );
    expect(rCreate.status).toBe(500);
    await expect(rCreate.json()).resolves.toEqual({
      success: false,
      error: "EVAL_USER_CREATION_FAILED",
    });
    expect(mocks.deleteUser).not.toHaveBeenCalled();

    mocks.insert.mockResolvedValueOnce({
      error: { message: 'violates check constraint "profiles_diet_check"' },
    });
    const rProfile = await evalTokenPOST(
      makeJsonRequest({
        profile: { diet: "eggetarian", allergens: [], city: "Hyderabad", budget: 500 },
      })
    );
    expect(rProfile.status).toBe(500);
    await expect(rProfile.json()).resolves.toEqual({
      success: false,
      error: "EVAL_PROFILE_CREATION_FAILED",
    });
    expect(mocks.deleteUser).toHaveBeenCalledWith(CREATED_USER_ID);

    mocks.signInWithPassword.mockResolvedValueOnce({
      data: { session: null },
      error: { message: "internal sign-in failure" },
    });
    const rToken = await evalTokenPOST(
      makeJsonRequest({
        profile: { diet: "veg", allergens: [], city: "Hyderabad", budget: 500 },
      })
    );
    expect(rToken.status).toBe(500);
    await expect(rToken.json()).resolves.toEqual({
      success: false,
      error: "EVAL_TOKEN_GENERATION_FAILED",
    });
    expect(mocks.deleteUser).toHaveBeenCalledTimes(2);
  });

  it("allows a 15-task evaluator burst from one IP and enforces 429 after 30 requests/min", async () => {
    for (let i = 0; i < 30; i++) {
      const ok = await evalTokenPOST(
        makeJsonRequest(
          { profile: { diet: "veg", allergens: [], city: "Hyderabad", budget: 500 } },
          "198.51.100.5"
        )
      );
      expect(ok.status).toBe(200);
    }

    const blocked = await evalTokenPOST(
      makeJsonRequest(
        { profile: { diet: "veg", allergens: [], city: "Hyderabad", budget: 500 } },
        "198.51.100.5"
      )
    );
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    await expect(blocked.json()).resolves.toEqual({
      success: false,
      error: "EVAL_TOKEN_RATE_LIMITED",
    });
  });

  it("returns 503 when public Supabase credentials are not configured", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const res = await evalTokenPOST(
      makeJsonRequest({
        profile: { diet: "veg", allergens: [], city: "Hyderabad", budget: 500 },
      })
    );
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toEqual({
      success: false,
      error: "EVAL_TOKEN_NOT_CONFIGURED",
    });
  });

  it("handles on_auth_user_created trigger row (23505) idempotently on the brand-new user ID", async () => {
    mocks.insert.mockResolvedValueOnce({
      error: { code: "23505", message: "duplicate key value" },
    });
    mocks.updateEq.mockResolvedValueOnce({ error: null });

    const res = await evalTokenPOST(
      makeJsonRequest({
        profile: {
          diet: "eggetarian",
          allergens: ["peanut"],
          city: "Hyderabad",
          budget: 650,
        },
      })
    );

    expect(res.status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        diet: "eggetarian",
        allergens: ["peanut"],
        default_budget: 650,
        preferred_city: "Hyderabad",
      })
    );
    expect(mocks.updateEq).toHaveBeenCalledWith("id", CREATED_USER_ID);
    expect(mocks.deleteUser).not.toHaveBeenCalled();
  });

  it("enforces DB-backed persistent rate limit 429 and fails closed with 503 on unexpected RPC errors", async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: { allowed: false, retry_after_seconds: 42 },
      error: null,
    });
    const limited = await evalTokenPOST(
      makeJsonRequest({
        profile: { diet: "veg", allergens: [], city: "Hyderabad", budget: 500 },
      })
    );
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("42");

    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "XX000", message: "database connection reset" },
    });
    const unavailable = await evalTokenPOST(
      makeJsonRequest({
        profile: { diet: "veg", allergens: [], city: "Hyderabad", budget: 500 },
      })
    );
    expect(unavailable.status).toBe(503);
    await expect(unavailable.json()).resolves.toEqual({
      success: false,
      error: "EVAL_TOKEN_RATE_LIMIT_UNAVAILABLE",
    });
    expect(mocks.createUser).not.toHaveBeenCalled();
  });

  it("accepts the official flat JSON body format and seeds a default test address", async () => {
    const res = await evalTokenPOST(
      makeJsonRequest({
        diet: "veg",
        allergens: ["peanut"],
        city: "Bengaluru",
        budget: 500,
      })
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    await expect(res.json()).resolves.toEqual({ token: ISSUED_JWT });

    expect(mocks.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: CREATED_USER_ID,
        diet: "veg",
        allergens: ["peanut"],
        default_budget: 500,
        preferred_city: "Bengaluru",
      })
    );
    expect(mocks.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: CREATED_USER_ID,
        city: "Bengaluru",
        is_default: true,
        label: "Eval Test Address",
      })
    );

    // Flat body with injected userId must still be rejected.
    const flatInjected = await evalTokenPOST(
      makeJsonRequest({
        userId: "hijack",
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        budget: 500,
      })
    );
    expect(flatInjected.status).toBe(400);
  });

  it("accepts omitted budget (matching 39/40 official dataset intents) and stores default_budget as null", async () => {
    const res = await evalTokenPOST(
      makeJsonRequest({
        diet: "veg",
        allergens: ["peanut"],
        city: "Bengaluru",
      })
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    await expect(res.json()).resolves.toEqual({ token: ISSUED_JWT });
    expect(mocks.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: CREATED_USER_ID,
        diet: "veg",
        allergens: ["peanut"],
        default_budget: null,
        preferred_city: "Bengaluru",
      })
    );
  });

  it("cleans up the created auth user when default address insertion fails", async () => {
    mocks.insert
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: { message: "address insert failed" } });

    const res = await evalTokenPOST(
      makeJsonRequest({
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        budget: 500,
      })
    );
    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toEqual({
      success: false,
      error: "EVAL_ADDRESS_CREATION_FAILED",
    });
    expect(mocks.deleteUser).toHaveBeenCalledWith(CREATED_USER_ID);
  });
});
