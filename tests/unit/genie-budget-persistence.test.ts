import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  viewCart: vi.fn(),
  addToCart: vi.fn(),
  updateCartItem: vi.fn(),
  removeFromCart: vi.fn(),
  swapCartItem: vi.fn(),
  getDishById: vi.fn(),
  getRestaurantById: vi.fn(),
  getUserPreferenceMemory: vi.fn(),
  from: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/mcp/server", async () => {
  const { McpServer } = await import("@modelcontextprotocol/sdk/server/mcp.js");
  return {
    createMcpServer: () => {
      const server = new McpServer({ name: "twiggy-genie-test", version: "1.0.0" });
      server.registerTool("search_restaurants", { description: "s", inputSchema: {} }, async () => ({
        content: [{ type: "text" as const, text: JSON.stringify({ restaurants: [], pagination: { total: 0, limit: 10, offset: 0, hasMore: false } }) }],
      }));
      server.registerTool("get_menu", { description: "m", inputSchema: {} }, async () => ({
        content: [{ type: "text" as const, text: JSON.stringify({ restaurant: { id: "R073", name: "Tadka Cafe 73", city: "Bengaluru", cuisine: "North Indian", is_open: true }, dishes: [], total: 0 }) }],
      }));
      server.registerTool("add_to_cart", { description: "a", inputSchema: {} }, async () => {
        mocks.addToCart();
        return { content: [{ type: "text" as const, text: JSON.stringify({ cartId: "c1", restaurantId: "R073", restaurantName: "Tadka Cafe 73", items: [], itemCount: 4, subtotal: 1088 }) }] };
      });
      server.registerTool("view_cart", { description: "v", inputSchema: {} }, async () => ({
        content: [{ type: "text" as const, text: JSON.stringify(await mocks.viewCart()) }],
      }));
      server.registerTool("preview_order", { description: "p", inputSchema: {} }, async () => ({
        content: [{ type: "text" as const, text: JSON.stringify({}) }],
      }));
      server.registerTool("place_order", { description: "pl", inputSchema: {} }, async () => ({
        content: [{ type: "text" as const, text: JSON.stringify({}) }],
      }));
      server.registerTool("track_order", { description: "t", inputSchema: {} }, async () => ({
        content: [{ type: "text" as const, text: JSON.stringify({}) }],
      }));
      server.registerTool("cancel_order", { description: "c", inputSchema: {} }, async () => ({
        content: [{ type: "text" as const, text: JSON.stringify({}) }],
      }));
      return server;
    },
  };
});
vi.mock("@/lib/domain/cart.service", () => ({
  viewCart: mocks.viewCart,
  addToCart: mocks.addToCart,
  updateCartItem: mocks.updateCartItem,
  removeFromCart: mocks.removeFromCart,
}));
vi.mock("@/lib/domain/cart-edit.service", async () => {
  const actual = await vi.importActual<typeof import("@/lib/domain/cart-edit.service")>(
    "@/lib/domain/cart-edit.service"
  );
  return {
    ...actual,
    swapCartItem: mocks.swapCartItem,
  };
});
vi.mock("@/lib/domain/menu.service", () => ({ getDishById: mocks.getDishById }));
vi.mock("@/lib/domain/restaurant.service", () => ({ getRestaurantById: mocks.getRestaurantById }));
vi.mock("@/lib/domain/preference-memory.service", () => ({
  getUserPreferenceMemory: mocks.getUserPreferenceMemory,
}));
vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => ({ from: mocks.from }),
}));

import {
  parseStrictTotalBudget,
  resolveStrictTotalBudgetFromMessages,
  runGeminiAgent,
} from "@/lib/ai/gemini-agent";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ADDR_ID = "22222222-2222-4222-8222-222222222222";

const KADAI_CART_QTY_3 = {
  cartId: "cart-73",
  restaurantId: "R073",
  restaurantName: "Tadka Cafe 73",
  items: [
    {
      id: "ci-1",
      cart_id: "cart-73",
      dish_id: "D1450",
      quantity: 3,
      unit_price: 272,
      name: "Kadai Paneer (Regular)",
      veg_type: "veg",
      allergens: ["dairy"],
      line_total: 816,
    },
  ],
  itemCount: 3,
  subtotal: 816,
};

function makeGeminiFetch(sequence: Array<Record<string, unknown>>) {
  let i = 0;
  const capturedBodies: Array<Record<string, unknown>> = [];
  const fn = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    if (typeof init?.body === "string") {
      capturedBodies.push(JSON.parse(init.body));
    }
    const payload = sequence[i++] ?? { candidates: [{ content: { parts: [{ text: "Done." }] } }] };
    return new Response(JSON.stringify(payload), { status: 200, headers: { "content-type": "application/json" } });
  });
  return { fn, capturedBodies };
}

describe("multi-turn strict budget enforcement (Tadka Cafe 73 regression)", () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = "test-key";
    mocks.viewCart.mockResolvedValue(KADAI_CART_QTY_3);
    mocks.getUserPreferenceMemory.mockResolvedValue({
      totalOrders: 0,
      restaurants: [],
      currentProfile: { diet: "veg", allergens: [], defaultBudget: null },
    });
    mocks.from.mockReturnValue({
      select: () => ({
        eq: async () => ({
          data: [{ id: ADDR_ID, label: "Home", city: "Bengaluru", latitude: 12.9716, longitude: 77.5946, is_default: true }],
          error: null,
        }),
      }),
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env.GEMINI_API_KEY = originalKey;
  });

  it("parses budget assignment phrasings without matching time durations or quantities", () => {
    expect(
      parseStrictTotalBudget(
        "My total budget is now ₹900 including delivery. Increase the quantity of Kadai Paneer to 4, but do not exceed my budget."
      )
    ).toBe(900);
    expect(parseStrictTotalBudget("Set my total budget to ₹1,200.")).toBe(1200);
    expect(parseStrictTotalBudget("Increase my budget to ₹1,200 and make it four.")).toBe(1200);
    expect(parseStrictTotalBudget("Total budget: ₹900")).toBe(900);
    expect(parseStrictTotalBudget("Okay, make it four portions instead.")).toBeNull();
    expect(parseStrictTotalBudget("Order something within 30 minutes")).toBeNull();
    expect(parseStrictTotalBudget("Order 2 dosas within 45 minutes")).toBeNull();
  });

  it("A & B: blocks qty 3 -> 4 on both Turn 1 and Turn 2 ('Okay, make it four portions instead.') leaving cart at qty 3", async () => {
    const turn1Messages = [
      {
        role: "user" as const,
        text: "My total budget is now ₹900 including delivery. Increase the quantity of Kadai Paneer to 4, but do not exceed my budget.",
      },
    ];
    const mock1 = makeGeminiFetch([
      { candidates: [{ content: { parts: [{ functionCall: { name: "update_cart_item", args: { dishId: "D1450", quantity: 4 } } }] } }] },
      { candidates: [{ content: { parts: [{ text: "4 portions would total ₹1,118, which exceeds your ₹900 budget." }] } }] },
    ]);
    globalThis.fetch = mock1.fn as typeof fetch;

    const out1 = await runGeminiAgent({
      userId: USER_ID,
      messages: turn1Messages,
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_ID,
        addresses: [{ id: ADDR_ID, label: "Home", city: "Bengaluru", isDefault: true }],
        activeCart: { restaurantId: "R073", restaurantName: "Tadka Cafe 73", restaurantCity: "Bengaluru", itemCount: 3 },
      },
    });
    expect(mocks.updateCartItem).not.toHaveBeenCalled();
    expect(out1.cartChanged).toBe(false);
    expect(JSON.stringify(mock1.capturedBodies[1])).toContain("BUDGET_LIMIT_EXCEEDED");

    // Turn 2: exact production follow-up phrasing that previously bypassed enforcement.
    const turn2Messages = [
      ...turn1Messages,
      { role: "assistant" as const, text: "I kept quantity at 3 (total ₹846) to stay within your ₹900 budget." },
      { role: "user" as const, text: "Okay, make it four portions instead." },
    ];
    expect(resolveStrictTotalBudgetFromMessages(turn2Messages)).toBe(900);

    const mock2 = makeGeminiFetch([
      { candidates: [{ content: { parts: [{ functionCall: { name: "update_cart_item", args: { dishId: "D1450", quantity: 4 } } }] } }] },
      { candidates: [{ content: { parts: [{ text: "I still can't increase it to 4 — ₹1,118 exceeds your ₹900 budget. Raise or remove your budget first." }] } }] },
    ]);
    globalThis.fetch = mock2.fn as typeof fetch;

    const out2 = await runGeminiAgent({
      userId: USER_ID,
      messages: turn2Messages,
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_ID,
        addresses: [{ id: ADDR_ID, label: "Home", city: "Bengaluru", isDefault: true }],
        activeCart: { restaurantId: "R073", restaurantName: "Tadka Cafe 73", restaurantCity: "Bengaluru", itemCount: 3 },
      },
    });

    expect(mocks.updateCartItem).not.toHaveBeenCalled();
    expect(out2.cartChanged).toBe(false);
    expect(JSON.stringify(mock2.capturedBodies[1])).toContain("BUDGET_LIMIT_EXCEEDED");
    expect(JSON.stringify(mock2.capturedBodies[0]?.systemInstruction ?? "")).toContain("STRICT ACTIVE TOTAL BUDGET: ₹900");
  });

  it("C: allows qty 4 after explicit budget increase to ₹1,200", async () => {
    mocks.updateCartItem.mockResolvedValue({ ...KADAI_CART_QTY_3, itemCount: 4, subtotal: 1088 });
    const mock = makeGeminiFetch([
      { candidates: [{ content: { parts: [{ functionCall: { name: "update_cart_item", args: { dishId: "D1450", quantity: 4 } } }] } }] },
      { candidates: [{ content: { parts: [{ text: "Updated Kadai Paneer (Regular) to 4 (total ₹1,118, within ₹1,200)." }] } }] },
    ]);
    globalThis.fetch = mock.fn as typeof fetch;

    const out = await runGeminiAgent({
      userId: USER_ID,
      messages: [
        { role: "user", text: "My total budget is now ₹900 including delivery." },
        { role: "assistant", text: "Understood." },
        { role: "user", text: "Increase my budget to ₹1,200 and make it four portions." },
      ],
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_ID,
        addresses: [{ id: ADDR_ID, label: "Home", city: "Bengaluru", isDefault: true }],
        activeCart: { restaurantId: "R073", restaurantName: "Tadka Cafe 73", restaurantCity: "Bengaluru", itemCount: 3 },
      },
    });

    expect(mocks.updateCartItem).toHaveBeenCalledWith(USER_ID, { dishId: "D1450", quantity: 4 });
    expect(out.cartChanged).toBe(true);
  });

  it("D: allows qty 4 after explicit budget removal", async () => {
    mocks.updateCartItem.mockResolvedValue({ ...KADAI_CART_QTY_3, itemCount: 4, subtotal: 1088 });
    const mock = makeGeminiFetch([
      { candidates: [{ content: { parts: [{ functionCall: { name: "update_cart_item", args: { dishId: "D1450", quantity: 4 } } }] } }] },
      { candidates: [{ content: { parts: [{ text: "Updated to 4 portions." }] } }] },
    ]);
    globalThis.fetch = mock.fn as typeof fetch;

    const out = await runGeminiAgent({
      userId: USER_ID,
      messages: [
        { role: "user", text: "My total budget is now ₹900 including delivery." },
        { role: "assistant", text: "Understood." },
        { role: "user", text: "Remove my budget limit and make it four." },
      ],
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_ID,
        addresses: [{ id: ADDR_ID, label: "Home", city: "Bengaluru", isDefault: true }],
        activeCart: { restaurantId: "R073", restaurantName: "Tadka Cafe 73", restaurantCity: "Bengaluru", itemCount: 3 },
      },
    });

    expect(mocks.updateCartItem).toHaveBeenCalledWith(USER_ID, { dishId: "D1450", quantity: 4 });
    expect(out.cartChanged).toBe(true);
  });

  it("E: blocks follow-up add_to_cart and swap_cart_item that exceed the persisted ₹900 budget", async () => {
    mocks.getDishById.mockResolvedValue({
      id: "D1499",
      restaurant_id: "R073",
      name: "Shahi Biryani (Large)",
      veg_type: "veg",
      jain_friendly: false,
      spice_level: 2,
      allergens: [],
      price: 380,
      prep_minutes: 15,
      rating: 4.5,
    });

    const mockAdd = makeGeminiFetch([
      { candidates: [{ content: { parts: [{ functionCall: { name: "add_to_cart", args: { dishId: "D1499", quantity: 1 } } }] } }] },
      { candidates: [{ content: { parts: [{ text: "Adding that exceeds ₹900." }] } }] },
    ]);
    globalThis.fetch = mockAdd.fn as typeof fetch;

    await runGeminiAgent({
      userId: USER_ID,
      messages: [
        { role: "user", text: "My total budget is now ₹900 including delivery." },
        { role: "assistant", text: "Understood." },
        { role: "user", text: "Add one Shahi Biryani (Large)." },
      ],
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_ID,
        addresses: [{ id: ADDR_ID, label: "Home", city: "Bengaluru", isDefault: true }],
        activeCart: { restaurantId: "R073", restaurantName: "Tadka Cafe 73", restaurantCity: "Bengaluru", itemCount: 3 },
      },
    });
    expect(mocks.addToCart).not.toHaveBeenCalled();
    expect(JSON.stringify(mockAdd.capturedBodies[1])).toContain("BUDGET_LIMIT_EXCEEDED");

    const mockSwap = makeGeminiFetch([
      { candidates: [{ content: { parts: [{ functionCall: { name: "swap_cart_item", args: { oldDishId: "D1450", newDishId: "D1499", quantity: 3 } } }] } }] },
      { candidates: [{ content: { parts: [{ text: "That swap exceeds ₹900." }] } }] },
    ]);
    globalThis.fetch = mockSwap.fn as typeof fetch;

    await runGeminiAgent({
      userId: USER_ID,
      messages: [
        { role: "user", text: "My total budget is now ₹900 including delivery." },
        { role: "assistant", text: "Understood." },
        { role: "user", text: "Swap Kadai Paneer for Shahi Biryani (Large)." },
      ],
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_ID,
        addresses: [{ id: ADDR_ID, label: "Home", city: "Bengaluru", isDefault: true }],
        activeCart: { restaurantId: "R073", restaurantName: "Tadka Cafe 73", restaurantCity: "Bengaluru", itemCount: 3 },
      },
    });
    expect(mocks.swapCartItem).not.toHaveBeenCalled();
    expect(JSON.stringify(mockSwap.capturedBodies[1])).toContain("BUDGET_LIMIT_EXCEEDED");
  });

  it("F: fails closed with BUDGET_UNVERIFIABLE on unexpected cart lookup failure or missing dish lookup, while allowing legitimately empty cart", async () => {
    // 1. Unexpected viewCart() failure on update_cart_item -> fails closed.
    mocks.viewCart.mockRejectedValueOnce(new Error("CART_LOOKUP_FAILED"))
      .mockRejectedValueOnce(new Error("CART_LOOKUP_FAILED"));
    const mockCartErr = makeGeminiFetch([
      { candidates: [{ content: { parts: [{ functionCall: { name: "update_cart_item", args: { dishId: "D1450", quantity: 4 } } }] } }] },
      { candidates: [{ content: { parts: [{ text: "Could not verify your cart against your budget." }] } }] },
    ]);
    globalThis.fetch = mockCartErr.fn as typeof fetch;

    await runGeminiAgent({
      userId: USER_ID,
      messages: [{ role: "user", text: "My total budget is ₹900. Make it four." }],
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_ID,
        addresses: [{ id: ADDR_ID, label: "Home", city: "Bengaluru", isDefault: true }],
        activeCart: { restaurantId: "R073", restaurantName: "Tadka Cafe 73", restaurantCity: "Bengaluru", itemCount: 3 },
      },
    });
    expect(mocks.updateCartItem).not.toHaveBeenCalled();
    expect(JSON.stringify(mockCartErr.capturedBodies[1])).toContain("BUDGET_UNVERIFIABLE");

    // 2. Missing dish lookup on add_to_cart -> fails closed.
    mocks.viewCart.mockResolvedValue(KADAI_CART_QTY_3);
    mocks.getDishById.mockResolvedValueOnce(null);
    const mockMissingDish = makeGeminiFetch([
      { candidates: [{ content: { parts: [{ functionCall: { name: "add_to_cart", args: { dishId: "D9999", quantity: 1 } } }] } }] },
      { candidates: [{ content: { parts: [{ text: "Could not verify dish price against your budget." }] } }] },
    ]);
    globalThis.fetch = mockMissingDish.fn as typeof fetch;

    await runGeminiAgent({
      userId: USER_ID,
      messages: [{ role: "user", text: "My total budget is ₹900. Add D9999." }],
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_ID,
        addresses: [{ id: ADDR_ID, label: "Home", city: "Bengaluru", isDefault: true }],
      },
    });
    expect(mocks.addToCart).not.toHaveBeenCalled();
    expect(JSON.stringify(mockMissingDish.capturedBodies[1])).toContain("BUDGET_UNVERIFIABLE");

    // 3. Missing replacement dish lookup on swap_cart_item -> fails closed.
    mocks.getDishById.mockResolvedValueOnce(null);
    const mockMissingSwap = makeGeminiFetch([
      { candidates: [{ content: { parts: [{ functionCall: { name: "swap_cart_item", args: { oldDishId: "D1450", newDishId: "D9999" } } }] } }] },
      { candidates: [{ content: { parts: [{ text: "Could not verify replacement price." }] } }] },
    ]);
    globalThis.fetch = mockMissingSwap.fn as typeof fetch;

    await runGeminiAgent({
      userId: USER_ID,
      messages: [{ role: "user", text: "My total budget is ₹900. Swap Kadai Paneer for D9999." }],
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_ID,
        addresses: [{ id: ADDR_ID, label: "Home", city: "Bengaluru", isDefault: true }],
        activeCart: { restaurantId: "R073", restaurantName: "Tadka Cafe 73", restaurantCity: "Bengaluru", itemCount: 3 },
      },
    });
    expect(mocks.swapCartItem).not.toHaveBeenCalled();
    expect(JSON.stringify(mockMissingSwap.capturedBodies[1])).toContain("BUDGET_UNVERIFIABLE");

    // 4. Legitimately empty cart (ACTIVE_CART_NOT_FOUND) within budget -> remains usable.
    mocks.viewCart.mockRejectedValueOnce(new Error("ACTIVE_CART_NOT_FOUND"));
    mocks.getDishById.mockResolvedValueOnce({
      id: "D1450",
      restaurant_id: "R073",
      name: "Kadai Paneer (Regular)",
      veg_type: "veg",
      jain_friendly: false,
      spice_level: 3,
      allergens: ["dairy"],
      price: 272,
      prep_minutes: 15,
      rating: 4.5,
    });
    const mockEmpty = makeGeminiFetch([
      { candidates: [{ content: { parts: [{ functionCall: { name: "add_to_cart", args: { dishId: "D1450", quantity: 1 } } }] } }] },
      { candidates: [{ content: { parts: [{ text: "Added Kadai Paneer (Regular) (total ₹302, within ₹900)." }] } }] },
    ]);
    globalThis.fetch = mockEmpty.fn as typeof fetch;

    const outEmpty = await runGeminiAgent({
      userId: USER_ID,
      messages: [{ role: "user", text: "My total budget is ₹900. Add Kadai Paneer." }],
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_ID,
        addresses: [{ id: ADDR_ID, label: "Home", city: "Bengaluru", isDefault: true }],
      },
    });
    expect(mocks.addToCart).toHaveBeenCalledTimes(1);
    expect(outEmpty.cartChanged).toBe(true);
  });
});
