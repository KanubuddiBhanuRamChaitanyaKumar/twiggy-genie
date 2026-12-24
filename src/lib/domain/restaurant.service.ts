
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
    query = query.ilike("cuisine", filters.cuisine);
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
    throw new Error(`Restaurant search failed: ${error.message}`);
  }

  let restaurants = (data ?? []) as Restaurant[];

  // Diet filtering is based on actual menu availability.
  // A restaurant qualifies only if it has at least one
  // dish matching the requested dietary preference.
  if (filters.diet && filters.diet !== "any") {
    let dishQuery = supabase
      .from("dishes")
      .select("restaurant_id");

    if (filters.diet === "veg") {
      dishQuery = dishQuery.eq("veg_type", "veg");
    } else if (filters.diet === "nonveg") {
      dishQuery = dishQuery.in("veg_type", ["nonveg", "egg"]);
    } else if (filters.diet === "jain") {
      dishQuery = dishQuery
        .eq("veg_type", "veg")
        .eq("jain_friendly", true);
    }

    const { data: matchingDishes, error: dishError } =
      await dishQuery;

    if (dishError) {
      throw new Error(
        `Diet availability lookup failed: ${dishError.message}`
      );
    }

    const eligibleRestaurantIds = new Set(
      (matchingDishes ?? []).map((dish) => dish.restaurant_id)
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
    throw new Error(`Restaurant lookup failed: ${error.message}`);
  }

  return data as Restaurant | null;
}
