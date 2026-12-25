
import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getRestaurantById } from "@/lib/domain/restaurant.service";

import {
  getMenuSchema,
  type GetMenuInput,
} from "@/lib/validation/schemas";

export interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export interface MenuResult {
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    is_open: boolean;
  };
  dishes: Dish[];
  total: number;
}

export async function getMenu(
  input: GetMenuInput
): Promise<MenuResult> {
  // Validate incoming menu request.
  const filters = getMenuSchema.parse(input);

  // Verify restaurant exists.
  const restaurant = await getRestaurantById(
    filters.restaurantId
  );

  if (!restaurant) {
    throw new Error("RESTAURANT_NOT_FOUND");
  }

  const supabase = getSupabaseAdmin();

  // Retrieve the restaurant's complete menu.
  const { data, error } = await supabase
    .from("dishes")
    .select(
      "id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating"
    )
    .eq("restaurant_id", filters.restaurantId)
    .order("rating", { ascending: false });

  if (error) {
    throw new Error("MENU_LOOKUP_FAILED");
  }

  let dishes = (data ?? []) as Dish[];

  // Dietary filtering.
  if (filters.diet === "veg") {
    dishes = dishes.filter(
      (dish) => dish.veg_type === "veg"
    );
  }

  if (filters.diet === "eggetarian") {
    dishes = dishes.filter(
      (dish) =>
        dish.veg_type === "veg" ||
        dish.veg_type === "egg"
    );
  }

  if (filters.diet === "nonveg") {
    dishes = dishes.filter(
      (dish) =>
        dish.veg_type === "nonveg" ||
        dish.veg_type === "egg"
    );
  }

  if (filters.diet === "jain") {
    dishes = dishes.filter(
      (dish) =>
        dish.veg_type === "veg" &&
        dish.jain_friendly === true
    );
  }

  // Explicit Jain-only filter.
  if (filters.jainFriendlyOnly === true) {
    dishes = dishes.filter(
      (dish) =>
        dish.veg_type === "veg" &&
        dish.jain_friendly === true
    );
  }

  // Allergen safety:
  // Exclude a dish if even one restricted allergen matches.
  const restrictedAllergens = new Set(
    filters.allergens.map((allergen) =>
      allergen.toLowerCase()
    )
  );

  if (restrictedAllergens.size > 0) {
    dishes = dishes.filter((dish) => {
      const dishAllergens = (dish.allergens ?? []).map(
        (allergen) => String(allergen).toLowerCase()
      );

      return !dishAllergens.some((allergen) =>
        restrictedAllergens.has(allergen)
      );
    });
  }

  // Maximum dish price in INR.
  if (filters.maxPrice !== undefined) {
    dishes = dishes.filter(
      (dish) => Number(dish.price) <= filters.maxPrice!
    );
  }

  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      is_open: restaurant.is_open,
    },
    dishes,
    total: dishes.length,
  };
}

// Retrieve one dish using its original dataset ID.
export async function getDishById(
  dishId: string
): Promise<Dish | null> {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("dishes")
    .select(
      "id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating"
    )
    .eq("id", dishId)
    .maybeSingle();

  if (error) {
    throw new Error("DISH_LOOKUP_FAILED");
  }

  return data as Dish | null;
}
