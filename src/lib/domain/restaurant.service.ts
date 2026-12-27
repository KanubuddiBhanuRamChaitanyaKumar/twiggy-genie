
import "server-only";

import { calculateDeliveryEta } from "@/lib/domain/eta.service";
import { assertDishAllowed } from "@/lib/domain/safety.service";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  searchRestaurantsSchema,
  type Allergen,
  type Diet,
  type SearchRestaurantsInput,
} from "@/lib/validation/schemas";

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  latitude: number;
  longitude: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  estimatedEtaMinutes?: number;
}

export interface RestaurantSearchResult {
  restaurants: Restaurant[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  };
}

function escapeLikePattern(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}

const DISH_PAGE_SIZE = 1000;

async function fetchEligibleRestaurantIdsForDiet(
  diet: "veg" | "eggetarian" | "nonveg" | "jain"
): Promise<Set<string>> {
  const supabase = getSupabaseAdmin();
  const eligible = new Set<string>();

  for (let offset = 0; ; offset += DISH_PAGE_SIZE) {
    let dishQuery = supabase
      .from("dishes")
      .select("restaurant_id")
      .order("id", { ascending: true })
      .range(offset, offset + DISH_PAGE_SIZE - 1);

    if (diet === "veg") {
      dishQuery = dishQuery.eq("veg_type", "veg");
    } else if (diet === "eggetarian") {
      dishQuery = dishQuery.in("veg_type", ["veg", "egg"]);
    } else if (diet === "nonveg") {
      dishQuery = dishQuery.in("veg_type", ["nonveg", "egg"]);
    } else if (diet === "jain") {
      dishQuery = dishQuery
        .eq("veg_type", "veg")
        .eq("jain_friendly", true);
    }

    const { data: matchingDishes, error: dishError } = await dishQuery;

    if (dishError) {
      throw new Error("RESTAURANT_SEARCH_FAILED");
    }

    const rows = matchingDishes ?? [];
    for (const dish of rows) {
      if (dish.restaurant_id) {
        eligible.add(dish.restaurant_id);
      }
    }

    if (rows.length < DISH_PAGE_SIZE) {
      break;
    }
  }

  return eligible;
}

async function fetchMinPrepMinutesByRestaurant(
  restaurantIds: string[],
  eligibility?: {
    diet?: Diet;
    allergens?: Allergen[];
  }
): Promise<Map<string, number>> {
  const minPrep = new Map<string, number>();
  if (restaurantIds.length === 0) return minPrep;

  const profileDiet: Diet = eligibility?.diet ?? "any";
  const profileAllergens: Allergen[] = eligibility?.allergens ?? [];
  const shouldCheckSafety =
    (profileDiet !== "any" && profileDiet !== "nonveg") ||
    profileAllergens.length > 0;

  const supabase = getSupabaseAdmin();
  for (let offset = 0; ; offset += DISH_PAGE_SIZE) {
    const { data, error } = await supabase
      .from("dishes")
      .select("restaurant_id, prep_minutes, veg_type, jain_friendly, allergens")
      .in("restaurant_id", restaurantIds)
      .order("id", { ascending: true })
      .range(offset, offset + DISH_PAGE_SIZE - 1);

    if (error) {
      throw new Error("RESTAURANT_SEARCH_FAILED");
    }

    const rows = data ?? [];
    for (const row of rows) {
      const restId = String(row.restaurant_id ?? "");
      const prep = Number(row.prep_minutes);
      if (!restId || !Number.isFinite(prep) || prep < 0) continue;

      if (shouldCheckSafety) {
        try {
          assertDishAllowed(
            {
              id: "",
              restaurant_id: restId,
              name: "",
              veg_type: (row.veg_type ?? "nonveg") as "veg" | "egg" | "nonveg",
              jain_friendly: Boolean(row.jain_friendly),
              spice_level: 0,
              allergens: Array.isArray(row.allergens)
                ? row.allergens.map((a) => String(a))
                : [],
              price: 1,
              prep_minutes: prep,
              rating: 0,
            },
            { diet: profileDiet, allergens: profileAllergens }
          );
        } catch {
          continue;
        }
      }

      const existing = minPrep.get(restId);
      if (existing === undefined || prep < existing) {
        minPrep.set(restId, prep);
      }
    }

    if (rows.length < DISH_PAGE_SIZE) {
      break;
    }
  }

  return minPrep;
}

export async function searchRestaurants(
  input: SearchRestaurantsInput,
  options?: { userId?: string; allergens?: Allergen[] }
): Promise<RestaurantSearchResult> {
  // Validate all incoming search parameters.
  const filters = searchRestaurantsSchema.parse(input);

  const supabase = getSupabaseAdmin();

  // Fetch restaurants using database-level filters.
  let query = supabase
    .from("restaurants")
    .select(
      "id, name, city, cuisine, description, latitude, longitude, rating, open_hours, is_open, price_band"
    )
    .order("rating", { ascending: false });

  if (filters.city) {
    query = query.eq("city", filters.city);
  }

  if (filters.cuisine) {
    query = query.ilike("cuisine", escapeLikePattern(filters.cuisine));
  }

  if (filters.maxPriceBand !== undefined) {
    query = query.lte("price_band", filters.maxPriceBand);
  }

  if (filters.minRating !== undefined) {
    query = query.gte("rating", filters.minRating);
  }

  if (filters.openNow === true) {
    query = query.eq("is_open", true);
  } else if (filters.openNow === false) {
    query = query.eq("is_open", false);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error("RESTAURANT_SEARCH_FAILED");
  }

  let restaurants = (data ?? []) as Restaurant[];

  // Diet filtering is based on actual menu availability.
  // Paginate across all matching dishes so PostgREST's 1,000-row default cap
  // never silently drops qualifying restaurants.
  if (filters.diet && filters.diet !== "any") {
    const eligibleRestaurantIds = await fetchEligibleRestaurantIdsForDiet(
      filters.diet
    );

    restaurants = restaurants.filter((restaurant) =>
      eligibleRestaurantIds.has(restaurant.id)
    );
  }

  // Optional maximum delivery ETA filter (applied BEFORE pagination).
  // Reuses calculateDeliveryEta() strictly against the authenticated user's
  // own saved delivery address — never allows cross-user address lookup.
  if (filters.maxEtaMinutes !== undefined) {
    if (!options?.userId) {
      throw new Error("AUTHENTICATION_REQUIRED");
    }

    let addressQuery = supabase
      .from("addresses")
      .select("id, city, latitude, longitude")
      .eq("user_id", options.userId);

    if (filters.addressId) {
      addressQuery = addressQuery.eq("id", filters.addressId);
    } else {
      addressQuery = addressQuery
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1);
    }

    const { data: addressRow, error: addressError } =
      await addressQuery.maybeSingle();

    if (addressError) {
      throw new Error("RESTAURANT_SEARCH_FAILED");
    }
    if (!addressRow) {
      throw new Error("DELIVERY_ADDRESS_NOT_FOUND");
    }

    const addrCity = String(addressRow.city ?? "").trim();
    if (
      filters.city &&
      addrCity &&
      filters.city.trim().toLowerCase() !== addrCity.toLowerCase()
    ) {
      throw new Error("DELIVERY_CITY_MISMATCH");
    }

    const deliveryLocation = {
      latitude: Number(addressRow.latitude),
      longitude: Number(addressRow.longitude),
    };

    const sameCityRestaurants = restaurants.filter(
      (r) =>
        !addrCity ||
        !r.city ||
        r.city.trim().toLowerCase() === addrCity.toLowerCase()
    );
    const minPrepByRest = await fetchMinPrepMinutesByRestaurant(
      sameCityRestaurants.map((r) => r.id),
      {
        diet: filters.diet,
        allergens: options?.allergens,
      }
    );

    const etaFiltered: Restaurant[] = [];
    for (const restaurant of sameCityRestaurants) {
      const prepMinutes = minPrepByRest.get(restaurant.id);
      if (prepMinutes === undefined) continue;
      const eta = calculateDeliveryEta({
        restaurantLocation: {
          latitude: Number(restaurant.latitude),
          longitude: Number(restaurant.longitude),
        },
        deliveryLocation,
        preparationMinutes: prepMinutes,
      });
      if (eta.totalEtaMinutes <= filters.maxEtaMinutes) {
        etaFiltered.push({
          ...restaurant,
          estimatedEtaMinutes: eta.totalEtaMinutes,
        });
      }
    }
    restaurants = etaFiltered;
  }

  // Apply pagination after all filters.
  // This ensures total reflects the filtered result count.
  const total = restaurants.length;
  const paginatedRestaurants = restaurants.slice(
    filters.offset,
    filters.offset + filters.limit
  );

  return {
    restaurants: paginatedRestaurants,
    pagination: {
      total,
      limit: filters.limit,
      offset: filters.offset,
      hasMore: filters.offset + filters.limit < total,
    },
  };
}

// Retrieve one restaurant using its original dataset ID.
export async function getRestaurantById(
  restaurantId: string
): Promise<Restaurant | null> {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("restaurants")
    .select(
      "id, name, city, cuisine, description, latitude, longitude, rating, open_hours, is_open, price_band"
    )
    .eq("id", restaurantId)
    .maybeSingle();

  if (error) {
    throw new Error("RESTAURANT_LOOKUP_FAILED");
  }

  return data as Restaurant | null;
}
