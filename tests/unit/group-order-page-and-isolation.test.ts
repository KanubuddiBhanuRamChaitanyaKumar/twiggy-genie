import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  getRestaurantById: vi.fn(),
  getDishById: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => ({ from: mocks.from }),
}));
vi.mock("@/lib/domain/restaurant.service", () => ({
  getRestaurantById: mocks.getRestaurantById,
}));
vi.mock("@/lib/domain/menu.service", () => ({
  getDishById: mocks.getDishById,
}));

import {
  addGroupOrderItem,
  createGroupOrder,
  getGroupOrderView,
  submitGroupOrder,
} from "@/lib/domain/group-order.service";

const OWNER_ID = "11111111-1111-4111-8111-111111111111";
const PARTICIPANT_ID = "22222222-2222-4222-8222-222222222222";
const GROUP_ID = "33333333-3333-4333-8333-333333333333";
const SHARE_CODE = "valid_share_code_123456";

function mockTables(tables: {
  group: Record<string, unknown> | null;
  items?: Array<Record<string, unknown>>;
  profiles?: Array<Record<string, unknown>>;
  profileSingle?: Record<string, unknown> | null;
}) {
  mocks.from.mockImplementation((table: string) => {
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => chain,
      in: async () => ({
        data: table === "profiles" ? (tables.profiles ?? []) : [],
        error: null,
      }),
      order: async () => ({
        data: table === "group_order_items" ? (tables.items ?? []) : [],
        error: null,
      }),
      insert: () => ({
        select: () => ({
          single: async () => ({
            data: {
              id: GROUP_ID,
              owner_id: OWNER_ID,
              restaurant_id: "R001",
              title: "Team Lunch",
              share_code: SHARE_CODE,
              status: "OPEN",
              created_at: "2026-12-27T14:00:00Z",
            },
            error: null,
          }),
        }),
        then: (resolve: (val: unknown) => unknown) =>
          Promise.resolve({ error: null }).then(resolve),
      }),
      update: () => chain,
      maybeSingle: async () => {
        if (table === "group_orders") return { data: tables.group, error: null };
        if (table === "profiles") {
          return {
            data:
              "profileSingle" in tables
                ? tables.profileSingle
                : { full_name: "Priya", diet: "veg", allergens: ["peanut"], default_budget: 500 },
            error: null,
          };
        }
        return { data: null, error: null };
      },
      then: (resolve: (val: unknown) => unknown) =>
        Promise.resolve({ error: null }).then(resolve),
    };
    return chain;
  });
}

describe("group ordering shared-link page and isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getRestaurantById.mockResolvedValue({
      id: "R001",
      name: "Spice Hub",
      city: "Bengaluru",
      is_open: true,
    });
    mocks.getDishById.mockResolvedValue({
      id: "D0001",
      restaurant_id: "R001",
      name: "Paneer Bowl",
      veg_type: "veg",
      jain_friendly: true,
      allergens: [],
      price: 220,
      prep_minutes: 15,
      rating: 4.5,
      spice_level: 2,
    });
  });

  it("createGroupOrder returns a browser page shareUrl under /group/[id]?code=...", async () => {
    mockTables({ group: null });
    const created = await createGroupOrder(OWNER_ID, {
      restaurantId: "R001",
      title: "Team Lunch",
    });
    expect(created.shareUrl).toMatch(new RegExp(`^/group/${GROUP_ID}\\?code=`));
  });

  it("blocks access when shareCode is invalid or missing for a non-owner", async () => {
    mockTables({
      group: {
        id: GROUP_ID,
        owner_id: OWNER_ID,
        restaurant_id: "R001",
        title: "Team Lunch",
        share_code: SHARE_CODE,
        status: "OPEN",
        created_at: "2026-12-27T14:00:00Z",
      },
      items: [],
    });

    await expect(
      getGroupOrderView(PARTICIPANT_ID, GROUP_ID, "wrong_share_code")
    ).rejects.toThrow("GROUP_ORDER_FORBIDDEN");
  });

  it("allows participant with valid shareCode to view (hiding shareCode) and add safe dish", async () => {
    mockTables({
      group: {
        id: GROUP_ID,
        owner_id: OWNER_ID,
        restaurant_id: "R001",
        title: "Team Lunch",
        share_code: SHARE_CODE,
        status: "OPEN",
        created_at: "2026-12-27T14:00:00Z",
      },
      items: [],
      profiles: [{ id: PARTICIPANT_ID, diet: "veg", allergens: ["peanut"], default_budget: 500 }],
    });

    const view = await addGroupOrderItem(PARTICIPANT_ID, GROUP_ID, {
      shareCode: SHARE_CODE,
      dishId: "D0001",
      quantity: 2,
      participantName: "Priya",
    });
    expect(view.isOwner).toBe(false);
    expect(view.shareCode).toBe(""); // Never leak owner's shareCode to participants
  });

  it("blocks adding items to a closed group and blocks non-owner submission", async () => {
    mockTables({
      group: {
        id: GROUP_ID,
        owner_id: OWNER_ID,
        restaurant_id: "R001",
        title: "Team Lunch",
        share_code: SHARE_CODE,
        status: "SUBMITTED",
        created_at: "2026-12-27T14:00:00Z",
      },
      items: [],
    });
    await expect(
      addGroupOrderItem(PARTICIPANT_ID, GROUP_ID, {
        shareCode: SHARE_CODE,
        dishId: "D0001",
        quantity: 1,
      })
    ).rejects.toThrow("GROUP_ORDER_CLOSED");

    mockTables({
      group: {
        id: GROUP_ID,
        owner_id: OWNER_ID,
        restaurant_id: "R001",
        title: "Team Lunch",
        share_code: SHARE_CODE,
        status: "OPEN",
        created_at: "2026-12-27T14:00:00Z",
      },
      items: [
        {
          id: "gi-1",
          participant_id: PARTICIPANT_ID,
          participant_name: "Priya",
          dish_id: "D0001",
          dish_name: "Paneer Bowl",
          veg_type: "veg",
          jain_friendly: true,
          allergens: [],
          quantity: 1,
          unit_price: 220,
        },
      ],
      profiles: [{ id: PARTICIPANT_ID, diet: "veg", allergens: [], default_budget: 500 }],
    });

    await expect(
      submitGroupOrder(PARTICIPANT_ID, GROUP_ID, { confirmSubmit: true })
    ).rejects.toThrow("GROUP_ORDER_OWNER_ONLY");
  });

  it("blocks participant dish from another restaurant and allergen conflicts", async () => {
    mockTables({
      group: {
        id: GROUP_ID,
        owner_id: OWNER_ID,
        restaurant_id: "R001",
        title: "Team Lunch",
        share_code: SHARE_CODE,
        status: "OPEN",
        created_at: "2026-12-27T14:00:00Z",
      },
      items: [],
    });
    mocks.getDishById.mockResolvedValueOnce({
      id: "D0099",
      restaurant_id: "R002",
      name: "Other Dish",
      veg_type: "veg",
      jain_friendly: true,
      allergens: [],
      price: 150,
      prep_minutes: 10,
      rating: 4.2,
      spice_level: 1,
    });

    await expect(
      addGroupOrderItem(PARTICIPANT_ID, GROUP_ID, {
        shareCode: SHARE_CODE,
        dishId: "D0099",
        quantity: 1,
      })
    ).rejects.toThrow("CART_RESTAURANT_MISMATCH");

    mocks.getDishById.mockResolvedValueOnce({
      id: "D0002",
      restaurant_id: "R001",
      name: "Peanut Noodles",
      veg_type: "veg",
      jain_friendly: false,
      allergens: ["peanut"],
      price: 180,
      prep_minutes: 15,
      rating: 4.3,
      spice_level: 3,
    });

    await expect(
      addGroupOrderItem(PARTICIPANT_ID, GROUP_ID, {
        shareCode: SHARE_CODE,
        dishId: "D0002",
        quantity: 1,
      })
    ).rejects.toThrow(/ALLERGEN_VIOLATION/);
  });
});
