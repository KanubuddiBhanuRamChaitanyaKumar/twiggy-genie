import "server-only";

import { searchRestaurants } from "@/lib/domain/restaurant.service";
import { getMenu, type Dish } from "@/lib/domain/menu.service";
import { assertDishAllowed } from "@/lib/domain/safety.service";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { Allergen, City, Diet } from "@/lib/validation/schemas";

export type MealPeriod =
  | "breakfast"
  | "lunch"
  | "snack"
  | "dinner"
  | "late_night";

export interface TimeOfDayContext {
  period: MealPeriod;
  label: string;
  istHour: number;
  suggestedCuisines: string[];
  guidance: string;
}

export interface WeatherContext {
  available: boolean;
  source: "open-meteo" | "unavailable";
  temperatureC?: number;
  condition?: string;
  reason?: string;
}

export interface ContextualSuggestion {
  restaurantId: string;
  restaurantName: string;
  cuisine: string;
  dishId: string;
  dishName: string;
  price: number;
  prepMinutes: number;
  reason: string;
}

const CITY_COORDS: Record<City, { lat: number; lon: number }> = {
  Bengaluru: { lat: 12.9716, lon: 77.5946 },
  Mumbai: { lat: 19.076, lon: 72.8777 },
  Delhi: { lat: 28.6139, lon: 77.209 },
  Hyderabad: { lat: 17.385, lon: 78.4867 },
  Chennai: { lat: 13.0827, lon: 80.2707 },
  Pune: { lat: 18.5204, lon: 73.8567 },
};

export function getTimeOfDayMealContext(now = new Date()): TimeOfDayContext {
  const hourStr = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  }).format(now);
  const istHour = Number.parseInt(hourStr, 10) % 24;

  if (istHour >= 5 && istHour <= 10) {
    return {
      period: "breakfast",
      label: "Breakfast",
      istHour,
      suggestedCuisines: ["South Indian", "Healthy"],
      guidance: "Light, warm morning classics like dosa, idli, upma, or healthy bowls.",
    };
  }
  if (istHour >= 11 && istHour <= 15) {
    return {
      period: "lunch",
      label: "Lunch",
      istHour,
      suggestedCuisines: ["South Indian", "North Indian", "Biryani", "Healthy"],
      guidance: "Balanced meals, thalis, biryanis, or rice bowls for midday.",
    };
  }
  if (istHour >= 16 && istHour <= 18) {
    return {
      period: "snack",
      label: "Evening snack",
      istHour,
      suggestedCuisines: ["Street Food", "Desserts", "Chinese"],
      guidance: "Quick chaat, vada pav, momos, or light bites.",
    };
  }
  if (istHour >= 19 && istHour <= 22) {
    return {
      period: "dinner",
      label: "Dinner",
      istHour,
      suggestedCuisines: ["North Indian", "Biryani", "Chinese", "Seafood"],
      guidance: "Comforting curries, biryani, noodles, or grilled coastal plates.",
    };
  }
  return {
    period: "late_night",
    label: "Late night",
    istHour,
    suggestedCuisines: ["Biryani", "Chinese", "Street Food", "Desserts"],
    guidance: "Quick, open-now comfort dishes and desserts.",
  };
}

function describeWmoCode(code: number): string {
  if (code === 0) return "clear";
  if (code <= 3) return "partly cloudy";
  if (code >= 51 && code <= 67) return "rainy";
  if (code >= 80 && code <= 82) return "showers";
  if (code >= 95) return "thunderstorm";
  return "mild";
}

const WEATHER_CACHE_TTL_MS = 5 * 60 * 1000;
const weatherCache = new Map<City, { expiresAt: number; value: WeatherContext }>();

export function clearWeatherCacheForTests(): void {
  weatherCache.clear();
}

/**
 * Fetches live weather from Open-Meteo ONLY when ENABLE_WEATHER_LOOKUP === "true"
 * so builds/tests never depend on external network calls and weather is NEVER
 * fabricated when unavailable. Caches per city for 5 minutes.
 */
export async function fetchCityWeather(city: City): Promise<WeatherContext> {
  if (process.env.ENABLE_WEATHER_LOOKUP !== "true") {
    return {
      available: false,
      source: "unavailable",
      reason: "Live weather lookup is disabled (set ENABLE_WEATHER_LOOKUP=true to enable).",
    };
  }

  const cached = weatherCache.get(city);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const coords = CITY_COORDS[city];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,weather_code`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      return { available: false, source: "unavailable", reason: "Weather service unavailable." };
    }
    const json = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number };
    };
    const temp = json.current?.temperature_2m;
    const code = json.current?.weather_code;
    if (typeof temp !== "number" || !Number.isFinite(temp)) {
      return { available: false, source: "unavailable", reason: "Incomplete weather payload." };
    }
    const value: WeatherContext = {
      available: true,
      source: "open-meteo",
      temperatureC: temp,
      condition: typeof code === "number" ? describeWmoCode(code) : "mild",
    };
    weatherCache.set(city, { expiresAt: Date.now() + WEATHER_CACHE_TTL_MS, value });
    return value;
  } catch {
    return { available: false, source: "unavailable", reason: "Weather lookup timed out." };
  } finally {
    clearTimeout(timeout);
  }
}

export async function getContextualSuggestions(params: {
  city: City;
  userId?: string | null;
  now?: Date;
  weatherOverride?: WeatherContext;
}) {
  const timeContext = getTimeOfDayMealContext(params.now);
  const weather = params.weatherOverride ?? (await fetchCityWeather(params.city));

  let diet: Diet = "any";
  let allergens: Allergen[] = [];
  let maxBudget: number | null = null;

  if (params.userId) {
    const { data: profile } = await getSupabaseAdmin()
      .from("profiles")
      .select("diet, allergens, default_budget")
      .eq("id", params.userId)
      .maybeSingle();
    if (profile) {
      diet = (profile.diet ?? "any") as Diet;
      allergens = Array.isArray(profile.allergens)
        ? (profile.allergens as Allergen[])
        : [];
      maxBudget =
        profile.default_budget !== null && profile.default_budget !== undefined
          ? Number(profile.default_budget)
          : null;
    }
  }

  const searchRes = await searchRestaurants({
    city: params.city,
    openNow: true,
    diet: diet !== "any" ? diet : undefined,
    limit: 8,
    offset: 0,
  });

  const preferredSet = new Set(timeContext.suggestedCuisines);
  const ordered = [...searchRes.restaurants].sort(
    (a, b) =>
      Number(preferredSet.has(b.cuisine)) - Number(preferredSet.has(a.cuisine)) ||
      b.rating - a.rating
  );

  const suggestions: ContextualSuggestion[] = [];
  const rainy =
    weather.available &&
    weather.condition &&
    /rain|shower|thunder/.test(weather.condition);
  const hot = weather.available && typeof weather.temperatureC === "number" && weather.temperatureC >= 32;

  for (const rest of ordered.slice(0, 4)) {
    const menu = await getMenu({
      restaurantId: rest.id,
      diet: diet !== "any" ? diet : undefined,
      allergens,
      maxPrice: maxBudget !== null && maxBudget > 0 ? maxBudget : undefined,
    }).catch(() => null);

    if (!menu) continue;
    const safeDishes = menu.dishes.filter((d: Dish) => {
      try {
        assertDishAllowed(d, { diet, allergens });
        return true;
      } catch {
        return false;
      }
    });

    const pick = rainy
      ? safeDishes.find((d) => d.spice_level >= 3) ?? safeDishes[0]
      : hot
        ? safeDishes.find((d) => d.spice_level <= 2) ?? safeDishes[0]
        : safeDishes[0];

    if (!pick) continue;

    const weatherNote = rainy
      ? ` — great for rainy weather (${weather.temperatureC}°C)`
      : hot
        ? ` — light pick for warm weather (${weather.temperatureC}°C)`
        : "";

    suggestions.push({
      restaurantId: rest.id,
      restaurantName: rest.name,
      cuisine: rest.cuisine,
      dishId: pick.id,
      dishName: pick.name,
      price: Number(pick.price),
      prepMinutes: pick.prep_minutes,
      reason: `${timeContext.label} pick${weatherNote}`,
    });
  }

  return {
    city: params.city,
    timeContext,
    weather,
    appliedProfile: {
      diet,
      allergens,
      defaultBudget: maxBudget,
    },
    suggestions,
  };
}
