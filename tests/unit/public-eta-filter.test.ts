import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  requireUser: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => ({
    from: mocks.from,
  }),
}));
vi.mock("@/lib/domain/auth.service", () => ({
  requireUser: mocks.requireUser,
}));

import { searchRestaurants } from "@/lib/domain/restaurant.service";
import { GET as restaurantsGET } from "@/app/api/restaurants/route";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ADDR_ID = "22222222-2222-4222-8222-222222222222";

const RESTAURANTS = [
  {
    id: "R001",
    name: "Near Fast Kitchen",
    city: "Bengaluru",
    cuisine: "South Indian",
    description: "Quick",
    latitude: 12.9716,
    longitude: 77.5946,
    rating: 4.8,
    open_hours: "09:00-23:00",
    is_open: true,
    price_band: 1,
  },
  {
    id: "R002",
    name: "Slow Kitchen",
    city: "Bengaluru",
    cuisine: "South Indian",
    description: "Slow",
    latitude: 12.9716,
    longitude: 77.5946,
    rating: 4.7,
    open_hours: "09:00-23:00",
    is_open: true,
    price_band: 2,
  },
  {
    id: "R003",
    name: "Second Fast Kitchen",
    city: "Bengaluru",
    cuisine: "North Indian",
    description: "Fast too",
    latitude: 12.9716,
    longitude: 77.5946,
    rating: 4.6,
    open_hours: "09:00-23:00",
    is_open: true,
    price_band: 2,
  },
];

// Same coordinates as address -> distanceKm = 0, travelMinutes = 0, handoffBuffer = 5 min
// R001: prep 25 -> ETA 30 min (exact boundary <= 30)
// R002: prep 26 -> ETA 31 min (excluded > 30)
// R003: prep 10 -> ETA 15 min (included)
const DISH_ROWS = [
  { id: "D0001", restaurant_id: "R001", prep_minutes: 25 },
  { id: "D0002", restaurant_id: "R002", prep_minutes: 26 },
  { id: "D0003", restaurant_id: "R003", prep_minutes: 10 },
];

function setupDbMock(options?: { addressRow?: Record<string, unknown> | null; eqSpy?: (col: string, val: unknown) => void }) {
  mocks.from.mockImplementation((table: string) => {
    const eqCalls: Array<[string, unknown]> = [];
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: (col: string, val: unknown) => {
        eqCalls.push([col, val]);
        options?.eqSpy?.(col, val);
        return chain;
      },
      ilike: () => chain,
      lte: () => chain,
      gte: () => chain,
      in: () => chain,
      order: () => chain,
      limit: () => chain,
      range: async () => ({
        data: table === "dishes" ? DISH_ROWS : [],
        error: null,
      }),
      maybeSingle: async () => ({
        data:
          table === "addresses"
            ? options && "addressRow" in options
              ? options.addressRow
              : {
                  id: ADDR_ID,
                  city: "Bengaluru",
                  latitude: 12.9716,
                  longitude: 77.5946,
                }
            : null,
        error: null,
      }),
      then: (resolve: (val: unknown) => unknown) => {
        if (table === "restaurants") {
          return Promise.resolve({ data: RESTAURANTS, error: null }).then(resolve);
        }
        return Promise.resolve({ data: [], error: null }).then(resolve);
      },
    };
    return chain;
  });
}

describe("public commerce maxEtaMinutes filter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupDbMock();
    mocks.requireUser.mockResolvedValue({ id: USER_ID });
  });

  it("preserves public unauthenticated search when maxEtaMinutes is omitted", async () => {
    const res = await restaurantsGET(new Request("http://localhost/api/restaurants?city=Bengaluru&limit=2"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.restaurants).toHaveLength(2);
    expect(json.pagination.total).toBe(3);
    expect(mocks.requireUser).not.toHaveBeenCalled();
  });

  it("filters deterministically at the exact ETA boundary BEFORE pagination and scopes address lookup to userId", async () => {
    const eqSpy = vi.fn();
    setupDbMock({ eqSpy });

    const res = await searchRestaurants(
      { city: "Bengaluru", maxEtaMinutes: 30, addressId: ADDR_ID, limit: 1, offset: 0 },
      { userId: USER_ID }
    );

    // Must filter BEFORE pagination: R001 (30m) + R003 (15m) match; R002 (31m) excluded.
    expect(res.pagination.total).toBe(2);
    expect(res.pagination.hasMore).toBe(true);
    expect(res.restaurants).toHaveLength(1);
    expect(res.restaurants[0].id).toBe("R001");
    expect(res.restaurants[0].estimatedEtaMinutes).toBe(30);

    // Prevents cross-user address access.
    expect(eqSpy).toHaveBeenCalledWith("user_id", USER_ID);
    expect(eqSpy).toHaveBeenCalledWith("id", ADDR_ID);
  });

  it("requires authentication on REST /api/restaurants when maxEtaMinutes is provided", async () => {
    mocks.requireUser.mockRejectedValueOnce(new Error("AUTHENTICATION_REQUIRED"));
    const res = await restaurantsGET(
      new Request("http://localhost/api/restaurants?city=Bengaluru&maxEtaMinutes=30")
    );
    expect(res.status).toBe(401);
  });

  it("rejects missing address with DELIVERY_ADDRESS_NOT_FOUND (HTTP 400)", async () => {
    setupDbMock({ addressRow: null });
    const res = await restaurantsGET(
      new Request("http://localhost/api/restaurants?city=Bengaluru&maxEtaMinutes=30")
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({
      success: false,
      error: "DELIVERY_ADDRESS_NOT_FOUND",
    });
  });

  it("rejects city mismatch with DELIVERY_CITY_MISMATCH (HTTP 400)", async () => {
    setupDbMock({
      addressRow: {
        id: ADDR_ID,
        city: "Delhi",
        latitude: 28.6139,
        longitude: 77.209,
      },
    });
    const res = await restaurantsGET(
      new Request("http://localhost/api/restaurants?city=Bengaluru&maxEtaMinutes=30")
    );
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({
      success: false,
      error: "DELIVERY_CITY_MISMATCH",
    });
  });
});
