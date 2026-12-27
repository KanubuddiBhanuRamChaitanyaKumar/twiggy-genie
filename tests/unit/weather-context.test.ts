import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => ({ from: vi.fn() }),
}));
vi.mock("@/lib/domain/restaurant.service", () => ({
  searchRestaurants: vi.fn(),
}));
vi.mock("@/lib/domain/menu.service", () => ({
  getMenu: vi.fn(),
}));

import {
  clearWeatherCacheForTests,
  fetchCityWeather,
  getTimeOfDayMealContext,
} from "@/lib/domain/context-suggestions.service";

describe("weather context lookup and graceful fallback", () => {
  const originalFetch = globalThis.fetch;
  const originalFlag = process.env.ENABLE_WEATHER_LOOKUP;

  beforeEach(() => {
    clearWeatherCacheForTests();
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env.ENABLE_WEATHER_LOOKUP = originalFlag;
  });

  it("stays disabled by default without external calls", async () => {
    delete process.env.ENABLE_WEATHER_LOOKUP;
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as typeof fetch;

    const result = await fetchCityWeather("Bengaluru");
    expect(result.available).toBe(false);
    expect(result.source).toBe("unavailable");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns real parsed weather and caches per city for 5 minutes", async () => {
    process.env.ENABLE_WEATHER_LOOKUP = "true";
    const fetchSpy = vi.fn(async () =>
      new Response(
        JSON.stringify({ current: { temperature_2m: 24.5, weather_code: 61 } }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );
    globalThis.fetch = fetchSpy as typeof fetch;

    const first = await fetchCityWeather("Bengaluru");
    const second = await fetchCityWeather("Bengaluru");
    expect(first).toEqual({
      available: true,
      source: "open-meteo",
      temperatureC: 24.5,
      condition: "rainy",
    });
    expect(second).toEqual(first);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("falls back gracefully when provider errors or times out while time-of-day stays active", async () => {
    process.env.ENABLE_WEATHER_LOOKUP = "true";
    globalThis.fetch = vi.fn(async () => {
      throw new Error("timeout");
    }) as typeof fetch;

    const weather = await fetchCityWeather("Mumbai");
    expect(weather.available).toBe(false);
    expect(weather.source).toBe("unavailable");

    const meal = getTimeOfDayMealContext(new Date("2026-12-27T14:30:00Z")); // 20:00 IST
    expect(meal.period).toBe("dinner");
    expect(meal.suggestedCuisines.length).toBeGreaterThan(0);
  });
});
