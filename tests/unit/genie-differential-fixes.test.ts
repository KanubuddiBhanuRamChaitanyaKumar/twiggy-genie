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
        content: [{ type: "text" as const, text: JSON.stringify({ restaurant: { id: "R001", name: "Spice Garden", city: "Bengaluru", cuisine: "North Indian", is_open: true }, dishes: [], total: 0 }) }],
      }));
      server.registerTool("add_to_cart", { description: "a", inputSchema: {} }, async () => {
        mocks.addToCart();
        return { content: [{ type: "text" as const, text: JSON.stringify({ cartId: "c1", restaurantId: "R001", restaurantName: "Spice Garden", items: [], itemCount: 1, subtotal: 200 }) }] };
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

import { SwapCartPartialError } from "@/lib/domain/cart-edit.service";
import { runGeminiAgent } from "@/lib/ai/gemini-agent";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ADDR_ID = "22222222-2222-4222-8222-222222222222";

const TWO_ITEM_CART = {
  cartId: "cart-1",
  restaurantId: "R001",
  restaurantName: "Spice Garden",
  items: [
    { id: "ci-1", cart_id: "cart-1", dish_id: "D0001", quantity: 1, unit_price: 200, name: "Paneer Tikka", veg_type: "veg", allergens: ["dairy"], line_total: 200 },
    { id: "ci-2", cart_id: "cart-1", dish_id: "D0002", quantity: 1, unit_price: 150, name: "Dal Tadka", veg_type: "veg", allergens: [], line_total: 150 },
  ],
  itemCount: 2,
  subtotal: 350,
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

describe("runGeminiAgent differential defect fixes", () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = "test-key";
    mocks.viewCart.mockResolvedValue(TWO_ITEM_CART);
    mocks.getUserPreferenceMemory.mockResolvedValue({
      totalOrders: 0,
      restaurants: [],
      currentProfile: { diet: "veg", allergens: [], defaultBudget: 1000 },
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

  it("removes the second active cart item even when menu memory contains only 1 dish", async () => {
    mocks.removeFromCart.mockResolvedValue({ ...TWO_ITEM_CART, items: [TWO_ITEM_CART.items[0]], itemCount: 1, subtotal: 200 });
    const mock = makeGeminiFetch([
      { candidates: [{ content: { parts: [{ functionCall: { name: "remove_from_cart", args: { dishId: "D0002" } } }] } }] },
      { candidates: [{ content: { parts: [{ text: "Removed Dal Tadka from your cart." }] } }] },
    ]);
    globalThis.fetch = mock.fn as typeof fetch;

    const out = await runGeminiAgent({
      userId: USER_ID,
      messages: [{ role: "user", text: "Remove the second item" }],
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_ID,
        addresses: [{ id: ADDR_ID, label: "Home", city: "Bengaluru", isDefault: true }],
        activeCart: { restaurantId: "R001", restaurantName: "Spice Garden", restaurantCity: "Bengaluru", itemCount: 2 },
        sessionMemory: {
          lastListKind: "dishes",
          lastDishes: [{ id: "D9999", restaurantId: "R001", restaurantName: "Spice Garden", name: "Only Menu Dish", price: 100, rating: 4, spiceLevel: 1, vegType: "veg", jainFriendly: true, prepMinutes: 10 }],
        },
      },
    });

    expect(mocks.removeFromCart).toHaveBeenCalledWith(USER_ID, "D0002");
    expect(out.cartChanged).toBe(true);
    expect(out.reply).not.toMatch(/only have \*\*1\*\* dish/i);
  });

  it("propagates SwapCartPartialError reconciliation by setting cartChanged=true and clearing orderPreview", async () => {
    const reconciled = { ...TWO_ITEM_CART, itemCount: 3, subtotal: 530 };
    mocks.swapCartItem.mockRejectedValue(
      new SwapCartPartialError("SWAP_PARTIAL_REMOVE_FAILED: both items remain", { rolledBack: false, cart: reconciled })
    );
    const mock = makeGeminiFetch([
      { candidates: [{ content: { parts: [{ functionCall: { name: "swap_cart_item", args: { oldDishId: "D0001", newDishId: "D0003" } } }] } }] },
      { candidates: [{ content: { parts: [{ text: "Swap partially completed; please review your cart." }] } }] },
    ]);
    globalThis.fetch = mock.fn as typeof fetch;

    const out = await runGeminiAgent({
      userId: USER_ID,
      messages: [{ role: "user", text: "Swap Paneer Tikka for Veg Pulao" }],
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_ID,
        addresses: [{ id: ADDR_ID, label: "Home", city: "Bengaluru", isDefault: true }],
        activeCart: { restaurantId: "R001", restaurantName: "Spice Garden", restaurantCity: "Bengaluru", itemCount: 2 },
      },
    });

    expect(out.cartChanged).toBe(true);
    expect(out.orderPreview).toBeNull();
    const toolResponseStr = JSON.stringify(mock.capturedBodies[1]);
    expect(toolResponseStr).toContain("partialSwap");
    expect(toolResponseStr).toContain("reconciledCart");
    expect(out.toolEvents[0].status).toBe("error");
  });

  it("fails closed with ETA_UNVERIFIABLE when dish lookup fails under a strict ETA constraint", async () => {
    mocks.getDishById.mockResolvedValue(null);
    const mock = makeGeminiFetch([
      { candidates: [{ content: { parts: [{ functionCall: { name: "add_to_cart", args: { dishId: "D0005", quantity: 1 } } }] } }] },
      { candidates: [{ content: { parts: [{ text: "Could not verify delivery time for that dish." }] } }] },
    ]);
    globalThis.fetch = mock.fn as typeof fetch;

    await runGeminiAgent({
      userId: USER_ID,
      messages: [{ role: "user", text: "Order something within 30 minutes" }],
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_ID,
        addresses: [{ id: ADDR_ID, label: "Home", city: "Bengaluru", isDefault: true }],
      },
    });

    expect(mocks.addToCart).not.toHaveBeenCalled();
    expect(JSON.stringify(mock.capturedBodies[1])).toContain("ETA_UNVERIFIABLE");
  });

  it("persists strict ETA across turns and rejects slow replacement dish in swap_cart_item", async () => {
    mocks.getDishById.mockResolvedValue({
      id: "D0003", restaurant_id: "R001", name: "Slow Biryani", veg_type: "veg",
      jain_friendly: false, spice_level: 2, allergens: [], price: 220, prep_minutes: 35, rating: 4.5,
    });
    mocks.getRestaurantById.mockResolvedValue({
      id: "R001", name: "Spice Garden", city: "Bengaluru", cuisine: "North Indian",
      description: "", latitude: 12.9716, longitude: 77.5946, rating: 4.5, open_hours: "09:00-23:00", is_open: true, price_band: 2,
    });
    const mock = makeGeminiFetch([
      { candidates: [{ content: { parts: [{ functionCall: { name: "swap_cart_item", args: { oldDishId: "D0001", newDishId: "D0003" } } }] } }] },
      { candidates: [{ content: { parts: [{ text: "That replacement exceeds your 30-minute limit." }] } }] },
    ]);
    globalThis.fetch = mock.fn as typeof fetch;

    await runGeminiAgent({
      userId: USER_ID,
      messages: [
        { role: "user", text: "I need food arriving within 30 minutes" },
        { role: "assistant", text: "Got it, filtering for 30 minutes." },
        { role: "user", text: "Swap Paneer Tikka for Slow Biryani" },
      ],
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_ID,
        addresses: [{ id: ADDR_ID, label: "Home", city: "Bengaluru", isDefault: true }],
        activeCart: { restaurantId: "R001", restaurantName: "Spice Garden", restaurantCity: "Bengaluru", itemCount: 2 },
      },
    });

    expect(mocks.swapCartItem).not.toHaveBeenCalled();
    expect(JSON.stringify(mock.capturedBodies[1])).toContain("ETA_LIMIT_EXCEEDED");
  });
});
