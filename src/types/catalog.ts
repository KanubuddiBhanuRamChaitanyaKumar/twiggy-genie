export type Restaurant = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  rating: number;
  is_open: boolean;
  price_band: number;
  open_hours?: string;
  latitude?: number;
  longitude?: number;
};

export type Dish = {
  id: string;
  restaurant_id?: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg" | string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
};

export type CartItem = {
  dish_id: string;
  quantity: number;
  unit_price: number;
  name: string;
  veg_type: string;
  allergens: string[];
  line_total: number;
};

export type Cart = {
  cartId: string;
  restaurantId: string;
  restaurantName: string;
  restaurantCity?: string;
  items: CartItem[];
  itemCount: number;
  subtotal: number;
};

export type DiscoverFilters = {
  city: string;
  cuisine: string;
  diet: string;
  openNow: boolean;
};

export type CuisineThemeKey =
  | "south-indian"
  | "chinese"
  | "street-food"
  | "healthy"
  | "north-indian"
  | "seafood"
  | "biryani"
  | "desserts"
  | "neutral";
