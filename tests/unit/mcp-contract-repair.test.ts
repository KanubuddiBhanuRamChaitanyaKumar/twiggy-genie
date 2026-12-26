import { beforeEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

const db = vi.hoisted(() => ({
  profile: { diet: "any", allergens: [] as string[], default_budget: null as number | null },
  dishes: [] as Array<Record<string, unknown>>,
  confirmation: null as Record<string, unknown> | null,
  activeCart: null as Record<string, unknown> | null,
  cartItems: [] as Array<Record<string, unknown>>,
  addresses: [] as Array<Record<string, unknown>>,
  rpc: vi.fn(),
  getUser: vi.fn(),
  cookieUser: null as { id: string } | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () =>
        db.cookieUser
          ? { data: { user: db.cookieUser }, error: null }
          : { data: { user: null }, error: { message: "no cookie" } },
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => ({
    auth: { getUser: db.getUser },
    rpc: db.rpc,
    from: (table: string) => {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      let pendingInsert: Record<string, unknown> | null = null;
      const source = (): Array<Record<string, unknown>> => {
        if (table === "profiles") return [{ id: "user-1", ...db.profile }];
        if (table === "restaurants") {
          return [
            {
              id: "R001",
              name: "Coastal Hub",
              city: "Chennai",
              cuisine: "Seafood",
              latitude: 13.08,
              longitude: 80.27,
              rating: 4.5,
              open_hours: "09:00-23:00",
              is_open: true,
              price_band: 2,
            },
          ];
        }
        if (table === "dishes") return db.dishes;
        if (table === "order_confirmations") return db.confirmation ? [db.confirmation] : [];
        if (table === "carts") return db.activeCart ? [db.activeCart] : [];
        if (table === "cart_items") return db.cartItems;
        if (table === "addresses") return db.addresses;
        return [];
      };
      const exec = async () => {
        if (pendingInsert) {
          return {
            data: [{ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", ...pendingInsert }],
            error: null,
          };
        }
        return {
          data: source().filter((row) => filters.every((fn) => fn(row))),
          error: null,
        };
      };
      const chain: Record<string, unknown> = {
        select: () => chain,
        insert: (payload: Record<string, unknown>) => {
          pendingInsert = payload;
          return chain;
        },
        update: () => chain,
        eq: (col: string, val: unknown) => {
          filters.push((row) => row[col] === val);
          return chain;
        },
        in: (col: string, vals: unknown[]) => {
          const s = new Set(vals);
          filters.push((row) => s.has(row[col]));
          return chain;
        },
        order: () => chain,
        limit: () => chain,
        maybeSingle: async () => {
          const res = await exec();
          return { data: res.data[0] ?? null, error: null };
        },
        single: async () => {
          const res = await exec();
          return { data: res.data[0] ?? null, error: res.data[0] ? null : { message: "NOT_FOUND" } };
        },
        then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
          exec().then(resolve, reject),
      };
      return chain;
    },
  }),
}));

import { createMcpServer } from "@/lib/mcp/server";
import { approveOrderConfirmation } from "@/lib/domain/approval.service";
import { requireUserFromRequest } from "@/lib/domain/auth.service";
import { previewOrder } from "@/lib/domain/order.service";

const USER_1 = "user-1";
const CONF_ID = "11111111-1111-4111-8111-111111111111";
const CART_ID = "22222222-2222-4222-8222-222222222222";
const ADDR_ID = "33333333-3333-4333-8333-333333333333";

const MENU_FIXTURE = [
  {
    id: "D0001",
    restaurant_id: "R001",
    name: "Jain Dal Khichdi",
    veg_type: "veg",
    jain_friendly: true,
    spice_level: 1,
    allergens: [],
    price: 180,
    prep_minutes: 15,
    rating: 4.7,
  },
  {
    id: "D0002",
    restaurant_id: "R001",
    name: "Peanut Noodles",
    veg_type: "veg",
    jain_friendly: false,
    spice_level: 2,
    allergens: ["peanut"],
    price: 210,
    prep_minutes: 15,
    rating: 4.4,
  },
  {
    id: "D0003",
    restaurant_id: "R001",
    name: "Egg Fried Rice",
    veg_type: "egg",
    jain_friendly: false,
    spice_level: 2,
    allergens: ["egg"],
    price: 220,
    prep_minutes: 18,
    rating: 4.3,
  },
  {
    id: "D0004",
    restaurant_id: "R001",
    name: "Prawn Curry",
    veg_type: "nonveg",
    jain_friendly: false,
    spice_level: 4,
    allergens: ["shellfish"],
    price: 390,
    prep_minutes: 25,
    rating: 4.6,
  },
];

async function callMcpGetMenu(args: Record<string, unknown>) {
  const server = createMcpServer(USER_1);
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(st), client.connect(ct)]);
  try {
    const res = await client.callTool({ name: "get_menu", arguments: args });
    return res as { isError?: boolean; structuredContent?: { dishes: Array<{ id: string }> } };
  } finally {
    await Promise.all([client.close(), server.close()]);
  }
}

describe("MCP get_menu saved-profile safety enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.dishes = [...MENU_FIXTURE];
  });

  it("filters peanut allergen even when caller omits allergens", async () => {
    db.profile = { diet: "any", allergens: ["peanut"], default_budget: null };
    const res = await callMcpGetMenu({ restaurantId: "R001" });
    expect(res.structuredContent?.dishes.map((d) => d.id)).toEqual(["D0001", "D0003", "D0004"]);
  });

  it("filters shellfish allergen even when caller omits allergens", async () => {
    db.profile = { diet: "nonveg", allergens: ["shellfish"], default_budget: null };
    const res = await callMcpGetMenu({ restaurantId: "R001" });
    expect(res.structuredContent?.dishes.map((d) => d.id)).toEqual(["D0001", "D0002", "D0003"]);
  });

  it("enforces veg diet and never loosens when caller passes diet: nonveg", async () => {
    db.profile = { diet: "veg", allergens: [], default_budget: null };
    const res = await callMcpGetMenu({ restaurantId: "R001", diet: "nonveg" });
    expect(res.structuredContent?.dishes.map((d) => d.id)).toEqual(["D0001", "D0002"]);
  });

  it("enforces jain diet strictly", async () => {
    db.profile = { diet: "jain", allergens: [], default_budget: null };
    const res = await callMcpGetMenu({ restaurantId: "R001" });
    expect(res.structuredContent?.dishes.map((d) => d.id)).toEqual(["D0001"]);
  });

  it("enforces eggetarian diet (allows veg + egg, blocks nonveg)", async () => {
    db.profile = { diet: "eggetarian", allergens: [], default_budget: null };
    const res = await callMcpGetMenu({ restaurantId: "R001" });
    expect(res.structuredContent?.dishes.map((d) => d.id)).toEqual(["D0001", "D0002", "D0003"]);
  });
});

describe("Secure external MCP confirmation binding & Bearer/cookie auth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.profile = { diet: "veg", allergens: [], default_budget: 500 };
    db.dishes = [...MENU_FIXTURE];
    db.activeCart = { id: CART_ID, user_id: USER_1, restaurant_id: "R001", status: "active" };
    db.cartItems = [{ id: "ci-1", cart_id: CART_ID, dish_id: "D0001", quantity: 1, unit_price: 180 }];
    db.confirmation = {
      id: CONF_ID,
      user_id: USER_1,
      cart_id: CART_ID,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      consumed_at: null,
      snapshot: {
        restaurant_id: "R001",
        items: [{ dishId: "D0001", quantity: 1, unitPrice: 180 }],
      },
    };
    db.addresses = [
      {
        id: ADDR_ID,
        user_id: USER_1,
        address_line: "Synthetic Eval Test Location",
        city: "Chennai",
        state: "Tamil Nadu",
        postal_code: "600001",
        latitude: 13.0827,
        longitude: 80.2707,
        is_default: true,
      },
    ];
    db.rpc.mockResolvedValue({ data: "2026-12-26T06:00:00Z", error: null });
    db.cookieUser = { id: "cookie-user" };
    db.getUser.mockImplementation(async (token: string) =>
      token === "valid-jwt"
        ? { data: { user: { id: "bearer-user" } }, error: null }
        : { data: { user: null }, error: { message: "bad" } }
    );
  });

  it("supports Bearer JWT independently, rejects invalid Bearer without cookie fallback, and preserves cookie auth", async () => {
    const bearer = await requireUserFromRequest(
      new Request("http://localhost/api/orders/approve", {
        headers: { Authorization: "Bearer valid-jwt" },
      })
    );
    expect(bearer.id).toBe("bearer-user");

    await expect(
      requireUserFromRequest(
        new Request("http://localhost/api/orders/approve", {
          headers: { Authorization: "Bearer bad-jwt" },
        })
      )
    ).rejects.toThrow("AUTHENTICATION_REQUIRED");

    const cookie = await requireUserFromRequest(
      new Request("http://localhost/api/orders/approve")
    );
    expect(cookie.id).toBe("cookie-user");
  });

  it("approves valid confirmation, rejects cross-user, expired, replayed, and mutated-cart confirmations", async () => {
    const ok = await approveOrderConfirmation(USER_1, CONF_ID);
    expect(ok.confirmationId).toBe(CONF_ID);
    expect(db.rpc).toHaveBeenCalledTimes(1);

    await expect(approveOrderConfirmation("other-user", CONF_ID)).rejects.toThrow("CONFIRMATION_NOT_FOUND");

    db.confirmation!.consumed_at = "2026-12-26T05:00:00Z";
    await expect(approveOrderConfirmation(USER_1, CONF_ID)).rejects.toThrow("CONFIRMATION_ALREADY_USED");

    db.confirmation!.consumed_at = null;
    db.confirmation!.expires_at = new Date(Date.now() - 10_000).toISOString();
    await expect(approveOrderConfirmation(USER_1, CONF_ID)).rejects.toThrow("CONFIRMATION_EXPIRED");

    // Cart quantity modified after preview
    db.confirmation!.expires_at = new Date(Date.now() + 60_000).toISOString();
    db.cartItems = [{ id: "ci-1", cart_id: CART_ID, dish_id: "D0001", quantity: 2, unit_price: 180 }];
    await expect(approveOrderConfirmation(USER_1, CONF_ID)).rejects.toThrow("CONFIRMATION_EXPIRED");

    // Cart restaurant swapped after preview
    db.cartItems = [{ id: "ci-1", cart_id: CART_ID, dish_id: "D0001", quantity: 1, unit_price: 180 }];
    db.activeCart!.restaurant_id = "R002";
    await expect(approveOrderConfirmation(USER_1, CONF_ID)).rejects.toThrow("CONFIRMATION_EXPIRED");
  });

  it("previewOrder resolves the user's default address when addressId is omitted", async () => {
    const preview = await previewOrder(USER_1);
    expect(preview.confirmationId).toBe("cccccccc-cccc-4ccc-8ccc-cccccccccccc");
    expect(preview.deliveryAddress).toContain("Synthetic Eval Test Location");
    expect(preview.total).toBe(210);
  });
});
