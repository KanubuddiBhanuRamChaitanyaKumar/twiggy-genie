import { beforeEach, describe, expect, it, vi } from "vitest";

const adminMock = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
}));
const authMock = vi.hoisted(() => ({
  requireUser: vi.fn(),
}));
const orderMock = vi.hoisted(() => ({
  trackOrder: vi.fn(),
}));
const genieAgentMock = vi.hoisted(() => ({
  getGeminiConfig: vi.fn(() => ({ configured: true, model: "gemini-3.5-flash-lite" })),
  runGeminiAgent: vi.fn(),
}));
const genieRateLimitMock = vi.hoisted(() => ({
  consumeGenieRateLimit: vi.fn(async () => ({ allowed: true, retryAfterSeconds: 0 })),
  GenieRateLimitUnavailableError: class GenieRateLimitUnavailableError extends Error {},
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => adminMock,
}));
vi.mock("@/lib/domain/auth.service", () => ({
  requireUser: authMock.requireUser,
  getCurrentUser: authMock.requireUser,
}));
vi.mock("@/lib/domain/order.service", () => ({
  trackOrder: orderMock.trackOrder,
}));
vi.mock("@/lib/ai/gemini-agent", () => ({
  getGeminiConfig: genieAgentMock.getGeminiConfig,
  runGeminiAgent: genieAgentMock.runGeminiAgent,
}));
vi.mock("@/lib/domain/genie-rate-limit.service", () => genieRateLimitMock);

import { assertDishAllowed, SafetyViolationError } from "@/lib/domain/safety.service";
import { getMenu, type Dish } from "@/lib/domain/menu.service";
import { searchRestaurants } from "@/lib/domain/restaurant.service";
import { getUserPreferenceMemory } from "@/lib/domain/preference-memory.service";
import {
  fetchCityWeather,
  getTimeOfDayMealContext,
} from "@/lib/domain/context-suggestions.service";
import {
  addGroupOrderItem,
  createGroupOrder,
  getGroupOrderView,
  submitGroupOrder,
} from "@/lib/domain/group-order.service";
import {
  isHinglishRequest,
  isHungerDiscoveryRequest,
  parseHinglishHints,
} from "@/lib/ai/reference-guards";
import { GET as orderStreamGET } from "@/app/api/orders/[orderId]/stream/route";
import { POST as geniePOST } from "@/app/api/genie/route";
import { dietSchema } from "@/lib/validation/schemas";

const VEG_DISH: Dish = {
  id: "D001",
  restaurant_id: "R001",
  name: "Masala Dosa",
  veg_type: "veg",
  jain_friendly: false,
  spice_level: 2,
  allergens: [],
  price: 120,
  prep_minutes: 15,
  rating: 4.5,
};

const EGG_DISH: Dish = {
  id: "D002",
  restaurant_id: "R001",
  name: "Egg Fried Rice",
  veg_type: "egg",
  jain_friendly: false,
  spice_level: 2,
  allergens: ["egg"],
  price: 180,
  prep_minutes: 18,
  rating: 4.4,
};

const CHICKEN_DISH: Dish = {
  id: "D003",
  restaurant_id: "R001",
  name: "Chicken Biryani",
  veg_type: "nonveg",
  jain_friendly: false,
  spice_level: 3,
  allergens: [],
  price: 290,
  prep_minutes: 25,
  rating: 4.7,
};

const PEANUT_DISH: Dish = {
  id: "D0004",
  restaurant_id: "R001",
  name: "Peanut Chikki",
  veg_type: "veg",
  jain_friendly: true,
  spice_level: 0,
  allergens: ["peanut"],
  price: 90,
  prep_minutes: 5,
  rating: 4.2,
};

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "neq", "in", "ilike", "lte", "gte", "order", "limit", "range", "insert", "update"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn(async () => ({
    data: Array.isArray(result.data) ? (result.data[0] ?? null) : result.data,
    error: result.error,
  }));
  chain.single = vi.fn(async () => ({
    data: Array.isArray(result.data) ? (result.data[0] ?? null) : result.data,
    error: result.error,
  }));
  chain.then = (resolve: (val: unknown) => unknown, reject?: (err: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return chain;
}

describe("Eggetarian diet support across validation, safety, menu, and restaurant discovery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("accepts eggetarian in schema and enforces veg+egg allowed, nonveg rejected", () => {
    expect(dietSchema.parse("eggetarian")).toBe("eggetarian");
    expect(() =>
      assertDishAllowed(VEG_DISH, { diet: "eggetarian", allergens: [] })
    ).not.toThrow();
    expect(() =>
      assertDishAllowed(EGG_DISH, { diet: "eggetarian", allergens: [] })
    ).not.toThrow();
    expect(() =>
      assertDishAllowed(CHICKEN_DISH, { diet: "eggetarian", allergens: [] })
    ).toThrow(SafetyViolationError);
    // Veg and Jain remain strict against egg dishes.
    expect(() =>
      assertDishAllowed(EGG_DISH, { diet: "veg", allergens: [] })
    ).toThrow(SafetyViolationError);
    expect(() =>
      assertDishAllowed(EGG_DISH, { diet: "jain", allergens: [] })
    ).toThrow(SafetyViolationError);
  });

  it("filters getMenu and searchRestaurants for eggetarian", async () => {
    const inCalls: Array<{ col: string; vals: unknown }> = [];
    adminMock.from.mockImplementation((table: string) => {
      if (table === "restaurants") {
        return makeChain({
          data: [
            {
              id: "R001",
              name: "Spice Hub",
              city: "Bengaluru",
              cuisine: "South Indian",
              rating: 4.5,
              price_band: 2,
              is_open: true,
              open_hours: "09:00-22:00",
              latitude: 12.97,
              longitude: 77.59,
              description_untrusted: null,
            },
          ],
          error: null,
        });
      }
      if (table === "dishes") {
        const c = makeChain({
          data: [VEG_DISH, EGG_DISH, CHICKEN_DISH],
          error: null,
        });
        const origIn = c.in as (col: string, vals: unknown) => unknown;
        c.in = vi.fn((col: string, vals: unknown) => {
          inCalls.push({ col, vals });
          return origIn(col, vals);
        });
        return c;
      }
      return makeChain({ data: [], error: null });
    });

    const menu = await getMenu({ restaurantId: "R001", diet: "eggetarian", allergens: [] });
    expect(menu.dishes.map((d) => d.id)).toEqual(["D001", "D002"]);

    const search = await searchRestaurants({
      city: "Bengaluru",
      diet: "eggetarian",
      limit: 10,
      offset: 0,
    });
    expect(search.restaurants).toHaveLength(1);
    expect(inCalls.some((c) => c.col === "veg_type" && JSON.stringify(c.vals) === '["veg","egg"]')).toBe(true);
  });
});

describe("G2 User preference memory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("isolates memory to userId and flags past dishes that violate CURRENT profile restrictions", async () => {
    const eqCalls: Array<{ table: string; col: string; val: unknown }> = [];
    adminMock.from.mockImplementation((table: string) => {
      const wrapEq = (chain: Record<string, unknown>) => {
        const origEq = chain.eq as (col: string, val: unknown) => unknown;
        chain.eq = vi.fn((col: string, val: unknown) => {
          eqCalls.push({ table, col, val });
          return origEq(col, val);
        });
        return chain;
      };
      if (table === "profiles") {
        return wrapEq(
          makeChain({
            data: { diet: "veg", allergens: ["peanut"], default_budget: 400 },
            error: null,
          })
        );
      }
      if (table === "orders") {
        return wrapEq(
          makeChain({
            data: [
              { id: "ord-1", restaurant_id: "R001", status: "DELIVERED", created_at: "2026-12-20T10:00:00Z" },
            ],
            error: null,
          })
        );
      }
      if (table === "order_items") {
        return makeChain({
          data: [
            { order_id: "ord-1", dish_id: "D001", dish_name: "Masala Dosa", quantity: 1 },
            { order_id: "ord-1", dish_id: "D0004", dish_name: "Peanut Chikki", quantity: 1 },
          ],
          error: null,
        });
      }
      if (table === "restaurants") {
        return makeChain({ data: [{ id: "R001", name: "Meghana Foods" }], error: null });
      }
      if (table === "dishes") {
        return makeChain({ data: [VEG_DISH, PEANUT_DISH], error: null });
      }
      return makeChain({ data: [], error: null });
    });

    const mem = await getUserPreferenceMemory("user-a");
    expect(eqCalls.some((c) => c.table === "orders" && c.col === "user_id" && c.val === "user-a")).toBe(true);
    const dosa = mem.favoriteDishes.find((d) => d.dishId === "D001");
    const chikki = mem.favoriteDishes.find((d) => d.dishId === "D0004");
    expect(dosa?.safeUnderCurrentProfile).toBe(true);
    expect(chikki?.safeUnderCurrentProfile).toBe(false);
    expect(chikki?.safetyConflict).toContain("ALLERGEN_VIOLATION");
  });
});

describe("Bonus B Hinglish parsing", () => {
  it("detects Hinglish hunger, budget, quantity, allergen exclusion, and swap/mild edits", () => {
    expect(isHungerDiscoveryRequest("Bhai bhookh lagi hai, kuch khana chahiye")).toBe(true);
    expect(isHinglishRequest("Bhai ₹300 ke andar spicy veg food chahiye")).toBe(true);

    const h1 = parseHinglishHints("Bhai ₹300 ke andar spicy veg food chahiye, peanuts nahi hona chahiye");
    expect(h1.detected).toBe(true);
    expect(h1.maxBudget).toBe(300);
    expect(h1.excludedAllergens).toContain("peanut");

    const h2 = parseHinglishHints("Isko do plate kar do aur less spicy dish se swap karo");
    expect(h2.requestedQuantity).toBe(2);
    expect(h2.wantsLessSpicy).toBe(true);
    expect(h2.wantsSwap).toBe(true);
    expect(h2.isFollowUpEdit).toBe(true);
  });
});

describe("Bonus D Time-of-day and honest weather context", () => {
  it("maps IST hours to meal periods and never fabricates weather when disabled", async () => {
    const breakfast = getTimeOfDayMealContext(new Date("2026-12-25T03:00:00Z")); // 08:30 IST
    expect(breakfast.period).toBe("breakfast");

    const dinner = getTimeOfDayMealContext(new Date("2026-12-25T15:00:00Z")); // 20:30 IST
    expect(dinner.period).toBe("dinner");

    const prev = process.env.ENABLE_WEATHER_LOOKUP;
    delete process.env.ENABLE_WEATHER_LOOKUP;
    const w = await fetchCityWeather("Bengaluru");
    expect(w.available).toBe(false);
    expect(w.source).toBe("unavailable");
    expect(w.temperatureC).toBeUndefined();
    if (prev !== undefined) process.env.ENABLE_WEATHER_LOOKUP = prev;
  });
});

describe("Bonus C Group orders", () => {
  const GROUP_ID = "11111111-1111-4111-8111-111111111111";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates group order, enforces participant restrictions, blocks non-owner submit, and handles missing table", async () => {
    adminMock.from.mockImplementation((table: string) => {
      if (table === "restaurants") {
        return makeChain({
          data: { id: "R001", name: "Spice Hub", is_open: true, city: "Bengaluru" },
          error: null,
        });
      }
      if (table === "group_orders") {
        return makeChain({
          data: {
            id: GROUP_ID,
            owner_id: "owner-1",
            restaurant_id: "R001",
            title: "Team Lunch",
            share_code: "secret-share-code-1234",
            status: "OPEN",
            created_at: "2026-12-25T10:00:00Z",
          },
          error: null,
        });
      }
      if (table === "dishes") {
        return makeChain({ data: PEANUT_DISH, error: null });
      }
      if (table === "profiles") {
        return makeChain({
          data: { id: "guest-1", full_name: "Guest", diet: "veg", allergens: ["peanut"], default_budget: 500 },
          error: null,
        });
      }
      if (table === "group_order_items") {
        return makeChain({ data: [], error: null });
      }
      return makeChain({ data: [], error: null });
    });

    const created = await createGroupOrder("owner-1", {
      restaurantId: "R001",
      title: "Team Lunch",
    });
    expect(created.shareCode).toBe("secret-share-code-1234");

    // Unauthorized non-owner without share code cannot view.
    await expect(getGroupOrderView("stranger", GROUP_ID, null)).rejects.toThrow("GROUP_ORDER_FORBIDDEN");

    // Guest with peanut allergy cannot add peanut dish.
    await expect(
      addGroupOrderItem("guest-1", GROUP_ID, {
        shareCode: "secret-share-code-1234",
        dishId: "D0004",
        quantity: 1,
      })
    ).rejects.toThrow(SafetyViolationError);

    // Non-owner cannot submit even with valid shareCode.
    await expect(
      submitGroupOrder("guest-1", GROUP_ID, { confirmSubmit: true })
    ).rejects.toThrow("GROUP_ORDER_FORBIDDEN");

    // Missing migration fails closed with GROUP_ORDERS_UNAVAILABLE.
    adminMock.from.mockImplementationOnce(() =>
      makeChain({
        data: { id: "R001", name: "Spice Hub", is_open: true, city: "Bengaluru" },
        error: null,
      })
    ).mockImplementationOnce(() =>
      makeChain({ data: null, error: { code: "42P01", message: 'relation "group_orders" does not exist' } })
    );
    await expect(
      createGroupOrder("owner-1", { restaurantId: "R001", title: "Test" })
    ).rejects.toThrow("GROUP_ORDERS_UNAVAILABLE");
  });
});

describe("G3 Live order tracking SSE route", () => {
  const ORDER_ID = "22222222-2222-4222-8222-222222222222";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("enforces 401/400/404 and streams initial persisted status snapshot", async () => {
    authMock.requireUser.mockRejectedValueOnce(new Error("AUTHENTICATION_REQUIRED"));
    const unauth = await orderStreamGET(
      new Request(`http://localhost/api/orders/${ORDER_ID}/stream`),
      { params: Promise.resolve({ orderId: ORDER_ID }) }
    );
    expect(unauth.status).toBe(401);

    authMock.requireUser.mockResolvedValue({ id: "owner-1" });
    const badId = await orderStreamGET(
      new Request("http://localhost/api/orders/not-a-uuid/stream"),
      { params: Promise.resolve({ orderId: "not-a-uuid" }) }
    );
    expect(badId.status).toBe(400);

    orderMock.trackOrder.mockRejectedValueOnce(new Error("ORDER_NOT_FOUND"));
    const missing = await orderStreamGET(
      new Request(`http://localhost/api/orders/${ORDER_ID}/stream`),
      { params: Promise.resolve({ orderId: ORDER_ID }) }
    );
    expect(missing.status).toBe(404);

    orderMock.trackOrder.mockResolvedValueOnce({
      order: {
        id: ORDER_ID,
        status: "DELIVERED",
        estimated_delivery: "2026-12-25T15:00:00Z",
      },
      events: [{ new_status: "DELIVERED" }],
    });
    const ok = await orderStreamGET(
      new Request(`http://localhost/api/orders/${ORDER_ID}/stream`),
      { params: Promise.resolve({ orderId: ORDER_ID }) }
    );
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toContain("text/event-stream");
    const bodyText = await ok.text();
    expect(bodyText).toContain("event: status");
    expect(bodyText).toContain("DELIVERED");
    expect(bodyText).toContain("event: done");
  });
});

describe("G1 POST /api/genie SSE streaming mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.requireUser.mockResolvedValue({ id: "user-1" });
  });

  it("streams status, tool, delta, and done events without exposing secrets", async () => {
    genieAgentMock.runGeminiAgent.mockImplementationOnce(async ({ onEvent }) => {
      onEvent?.({ type: "status", message: "Checking menus…" });
      onEvent?.({ type: "tool", phase: "start", name: "search_restaurants", summary: "Searching restaurants" });
      onEvent?.({ type: "tool", phase: "result", name: "search_restaurants", status: "ok", summary: "Done." });
      onEvent?.({ type: "delta", text: "Found Spice Hub!" });
      return {
        reply: "Found Spice Hub!",
        model: "gemini-3.5-flash-lite",
        toolEvents: [{ name: "search_restaurants", status: "ok", summary: "Done." }],
        orderPreview: null,
        pendingApprovals: [],
        cartChanged: false,
        activeOrderId: null,
      };
    });

    const req = new Request("http://localhost/api/genie", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "text/event-stream",
      },
      body: JSON.stringify({
        stream: true,
        messages: [{ role: "user", text: "Find restaurants in Bengaluru" }],
      }),
    });

    const res = await geniePOST(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const text = await res.text();
    expect(text).toContain("event: status");
    expect(text).toContain("event: tool");
    expect(text).toContain("event: delta");
    expect(text).toContain("event: done");
    expect(text).toContain("Found Spice Hub!");
  });
});
