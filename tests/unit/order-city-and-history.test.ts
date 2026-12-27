import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  viewCart: vi.fn(),
  getRestaurantById: vi.fn(),
  getDishById: vi.fn(),
  advanceOrderIfDue: vi.fn(),
  requireUser: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => ({
    from: mocks.from,
  }),
}));
vi.mock("@/lib/domain/cart.service", () => ({
  viewCart: mocks.viewCart,
}));
vi.mock("@/lib/domain/restaurant.service", () => ({
  getRestaurantById: mocks.getRestaurantById,
}));
vi.mock("@/lib/domain/menu.service", () => ({
  getDishById: mocks.getDishById,
}));
vi.mock("@/lib/domain/order-simulator.service", () => ({
  advanceOrderIfDue: mocks.advanceOrderIfDue,
}));
vi.mock("@/lib/domain/auth.service", () => ({
  requireUser: mocks.requireUser,
}));

import { listOrders, previewOrder } from "@/lib/domain/order.service";
import { POST as previewPOST } from "@/app/api/orders/preview/route";

const USER_ID = "00000000-0000-4000-8000-000000000010";
const ADDR_ID = "00000000-0000-4000-8000-000000000020";
const ORDER_ID = "00000000-0000-4000-8000-000000000030";
const DELIVERED_AT = "2026-12-26T16:40:00.000Z";

function setupPreviewMocks(params: {
  addressCity: string;
  restaurantCity: string;
  restaurantName?: string;
}) {
  mocks.viewCart.mockResolvedValue({
    cartId: "cart-1",
    restaurantId: "R001",
    restaurantName: params.restaurantName ?? "Spice Garden",
    items: [
      {
        dish_id: "D001",
        name: "Masala Dosa",
        quantity: 2,
        unit_price: 120,
        line_total: 240,
        veg_type: "veg",
        allergens: [],
      },
    ],
    itemCount: 2,
    subtotal: 240,
  });

  mocks.getRestaurantById.mockResolvedValue({
    id: "R001",
    name: params.restaurantName ?? "Spice Garden",
    city: params.restaurantCity,
    is_open: true,
    avg_prep_time_mins: 15,
    latitude: 12.9716,
    longitude: 77.5946,
  });

  mocks.getDishById.mockResolvedValue({
    id: "D001",
    restaurant_id: "R001",
    name: "Masala Dosa",
    price: 120,
    veg_type: "veg",
    jain_friendly: false,
    allergens: [],
    prep_minutes: 15,
  });

  mocks.from.mockImplementation((table: string) => {
    if (table === "addresses") {
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: ADDR_ID,
                  user_id: USER_ID,
                  address_line: "123 Sample Road",
                  city: params.addressCity,
                  state: "Test State",
                  postal_code: "110001",
                  latitude: 12.98,
                  longitude: 77.6,
                },
                error: null,
              }),
            }),
          }),
        }),
      };
    }

    if (table === "profiles") {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { diet: "any", allergens: [], default_budget: 2000 },
              error: null,
            }),
          }),
        }),
      };
    }

    if (table === "order_confirmations") {
      return {
        insert: () => ({
          select: () => ({
            single: async () => ({
              data: {
                id: "00000000-0000-4000-8000-000000000099",
                expires_at: new Date(Date.now() + 600_000).toISOString(),
              },
              error: null,
            }),
          }),
        }),
      };
    }

    throw new Error(`Unexpected table: ${table}`);
  });
}

describe("delivery city mismatch guard & order history enrichment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue({ id: USER_ID });
    mocks.advanceOrderIfDue.mockResolvedValue({ advanced: false });
  });

  it("rejects previewOrder when restaurant city and delivery address city differ", async () => {
    setupPreviewMocks({
      addressCity: "Delhi",
      restaurantCity: "Bengaluru",
      restaurantName: "Biryani Corner 118",
    });

    await expect(previewOrder(USER_ID, ADDR_ID)).rejects.toThrow(
      /DELIVERY_CITY_MISMATCH/
    );
  });

  it("allows previewOrder when restaurant city and delivery address city match case-insensitively", async () => {
    setupPreviewMocks({
      addressCity: "  bengaluru ",
      restaurantCity: "Bengaluru",
    });

    const preview = await previewOrder(USER_ID, ADDR_ID);
    expect(preview.confirmationId).toBe("00000000-0000-4000-8000-000000000099");
    expect(preview.subtotal).toBe(240);
    expect(preview.deliveryFee).toBe(30);
    expect(preview.total).toBe(270);
  });

  it("maps DELIVERY_CITY_MISMATCH to HTTP 400 in POST /api/orders/preview", async () => {
    setupPreviewMocks({
      addressCity: "Delhi",
      restaurantCity: "Bengaluru",
    });

    const req = new Request("http://localhost/api/orders/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ addressId: ADDR_ID }),
    });

    const res = await previewPOST(req);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toMatch(/DELIVERY_CITY_MISMATCH/);
  });

  it("enriches listOrders with restaurant metadata, items, and delivered_at", async () => {
    mocks.from.mockImplementation((table: string) => {
      if (table === "orders") {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: async () => ({
                  data: [
                    {
                      id: ORDER_ID,
                      restaurant_id: "R001",
                      status: "DELIVERED",
                      subtotal: 240,
                      delivery_fee: 30,
                      total_amount: 270,
                      estimated_delivery: "2026-12-26T16:45:00.000Z",
                      created_at: "2026-12-26T16:00:00.000Z",
                      updated_at: DELIVERED_AT,
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          }),
        };
      }

      if (table === "restaurants") {
        return {
          select: () => ({
            in: async () => ({
              data: [
                {
                  id: "R001",
                  name: "Chaat Hub 1",
                  city: "Bengaluru",
                  cuisine: "South Indian",
                  is_open: true,
                },
              ],
              error: null,
            }),
          }),
        };
      }

      if (table === "order_items") {
        return {
          select: () => ({
            in: () => ({
              order: async () => ({
                data: [
                  {
                    id: "item-1",
                    order_id: ORDER_ID,
                    dish_id: "D001",
                    dish_name: "Masala Dosa",
                    quantity: 2,
                    unit_price: 120,
                  },
                ],
                error: null,
              }),
            }),
          }),
        };
      }

      if (table === "order_events") {
        return {
          select: () => ({
            in: () => ({
              eq: () => ({
                order: async () => ({
                  data: [
                    {
                      order_id: ORDER_ID,
                      new_status: "DELIVERED",
                      created_at: DELIVERED_AT,
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          }),
        };
      }

      throw new Error(`Unexpected table: ${table}`);
    });

    const result = await listOrders(USER_ID);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: ORDER_ID,
      restaurant_name: "Chaat Hub 1",
      restaurant_city: "Bengaluru",
      restaurant_cuisine: "South Indian",
      restaurant_is_open: true,
      delivered_at: DELIVERED_AT,
    });
    expect(result[0].items).toEqual([
      {
        id: "item-1",
        dish_id: "D001",
        dish_name: "Masala Dosa",
        quantity: 2,
        unit_price: 120,
        line_total: 240,
      },
    ]);
  });
});
