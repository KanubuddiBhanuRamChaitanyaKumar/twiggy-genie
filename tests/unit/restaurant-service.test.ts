import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => ({ from: mocks.from }),
}));

import { searchRestaurants } from "@/lib/domain/restaurant.service";

describe("restaurant.service audit regressions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("paginates past PostgREST's 1,000-row cap when filtering by diet", async () => {
    const restaurants = Array.from({ length: 120 }, (_, i) => ({
      id: `R${String(i + 1).padStart(3, "0")}`,
      name: `Kitchen ${i + 1}`,
      city: "Bengaluru",
      cuisine: "South Indian",
      description: "Fresh food",
      latitude: 12.97,
      longitude: 77.59,
      rating: 4.5,
      open_hours: "09:00-22:00",
      is_open: true,
      price_band: 2,
    }));

    // Simulate 2,032 veg dishes spanning R001..R120 where R061..R120 only appear past row 1,000.
    const vegDishes = Array.from({ length: 2032 }, (_, i) => ({
      id: `D${String(i + 1).padStart(4, "0")}`,
      restaurant_id:
        i < 1000
          ? `R${String((i % 60) + 1).padStart(3, "0")}`
          : `R${String(((i - 1000) % 60) + 61).padStart(3, "0")}`,
    }));

    const rangesRequested: Array<[number, number]> = [];

    mocks.from.mockImplementation((table: string) => {
      let currentRange: [number, number] | null = null;
      const builder: Record<string, unknown> = {
        select: () => builder,
        order: () => builder,
        eq: () => builder,
        ilike: () => builder,
        lte: () => builder,
        gte: () => builder,
        in: () => builder,
        range: (fromIdx: number, toIdx: number) => {
          currentRange = [fromIdx, toIdx];
          rangesRequested.push([fromIdx, toIdx]);
          return builder;
        },
        then: (
          onFulfilled: (value: unknown) => unknown,
          onRejected?: (reason: unknown) => unknown
        ) => {
          const data =
            table === "restaurants"
              ? restaurants
              : currentRange
                ? vegDishes.slice(currentRange[0], currentRange[1] + 1)
                : vegDishes;
          return Promise.resolve({
            data,
            error: null,
          }).then(onFulfilled, onRejected);
        },
      };
      return builder;
    });

    const result = await searchRestaurants({
      diet: "veg",
      limit: 50,
      offset: 0,
    });

    expect(result.pagination.total).toBe(120);
    expect(rangesRequested).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("escapes LIKE wildcards in cuisine filter", async () => {
    const ilikeCalls: Array<[string, string]> = [];

    mocks.from.mockImplementation(() => {
      const builder: Record<string, unknown> = {
        select: () => builder,
        order: () => builder,
        eq: () => builder,
        ilike: (col: string, val: string) => {
          ilikeCalls.push([col, val]);
          return builder;
        },
        then: (
          onFulfilled: (value: unknown) => unknown,
          onRejected?: (reason: unknown) => unknown
        ) =>
          Promise.resolve({
            data: [],
            error: null,
          }).then(onFulfilled, onRejected),
      };
      return builder;
    });

    await searchRestaurants({ cuisine: "%_South\\Indian", limit: 10, offset: 0 });
    expect(ilikeCalls).toEqual([["cuisine", "\\%\\_South\\\\Indian"]]);
  });

  it("sanitizes database errors without leaking raw PostgREST messages", async () => {
    mocks.from.mockImplementation(() => {
      const builder: Record<string, unknown> = {
        select: () => builder,
        order: () => builder,
        then: (
          onFulfilled: (value: unknown) => unknown,
          onRejected?: (reason: unknown) => unknown
        ) =>
          Promise.resolve({
            data: null,
            error: { message: 'relation "public.restaurants" does not exist' },
          }).then(onFulfilled, onRejected),
      };
      return builder;
    });

    await expect(
      searchRestaurants({ limit: 10, offset: 0 })
    ).rejects.toThrow(/^RESTAURANT_SEARCH_FAILED$/);
  });
});
