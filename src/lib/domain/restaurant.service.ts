
import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  searchRestaurantsSchema,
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

export async function searchRestaurants(
  input: SearchRestaurantsInput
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
