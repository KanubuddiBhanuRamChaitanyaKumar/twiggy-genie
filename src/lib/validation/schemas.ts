
import { z } from "zod";

// Dataset-supported cities
export const citySchema = z.enum([
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
]);

// User dietary preferences
export const dietSchema = z.enum([
  "any",
  "veg",
  "eggetarian",
  "nonveg",
  "jain",
]);

// Dataset-supported allergens
export const allergenSchema = z.enum([
  "dairy",
  "egg",
  "gluten",
  "peanut",
  "shellfish",
  "soy",
  "tree_nut",
]);

// Dataset IDs must be preserved
export const restaurantIdSchema = z.string().regex(
  /^R\d{3}$/,
  "Invalid restaurant ID."
);

export const dishIdSchema = z.string().regex(
  /^D\d{4}$/,
  "Invalid dish ID."
);

// Restaurant search
export const searchRestaurantsSchema = z.object({
  city: citySchema.optional(),
  cuisine: z.string().trim().min(1).max(50).optional(),
  maxPriceBand: z.number().int().min(1).max(4).optional(),
  minRating: z.number().min(0).max(5).optional(),
  openNow: z.boolean().optional(),
  diet: dietSchema.optional(),
  maxEtaMinutes: z.number().int().min(5).max(180).optional(),
  addressId: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(50).default(10),
  offset: z.number().int().min(0).default(0),
});

// Menu retrieval
export const getMenuSchema = z.object({
  restaurantId: restaurantIdSchema,
  diet: dietSchema.optional(),
  allergens: z.array(allergenSchema).default([]),
  maxPrice: z.number().nonnegative().optional(),
  jainFriendlyOnly: z.boolean().optional(),
});

// Cart operations
export const addToCartSchema = z.object({
  dishId: dishIdSchema,
  quantity: z.number().int().min(1).max(50),
});

export const updateCartItemSchema = z.object({
  dishId: dishIdSchema,
  quantity: z.number().int().min(1).max(50),
});

// Order confirmation
export const previewOrderSchema = z.object({
  addressId: z.string().uuid().optional(),
});

export const placeOrderSchema = z.object({
  confirmationId: z.string().uuid(),
});

// Order tracking and cancellation
export const trackOrderSchema = z.object({
  orderId: z.string().uuid(),
});

export const cancelOrderSchema = z.object({
  orderId: z.string().uuid(),
  approvalId: z.string().uuid().optional(),
  reason: z.string().trim().max(250).optional(),
});

// User profile
export const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s-]{10,15}$/, "Invalid phone number.")
    .optional(),
  diet: dietSchema.default("any"),
  allergens: z.array(allergenSchema).default([]),
  defaultBudget: z.number().nonnegative().nullable().optional(),
  preferredCity: citySchema.optional(),
});

// Address
export const addressSchema = z.object({
  label: z.string().trim().max(50).optional(),
  addressLine: z.string().trim().min(5).max(300),
  city: citySchema,
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().regex(/^\d{6}$/),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  isDefault: z.boolean().optional().default(false),
});

// Shared inferred types
export type City = z.infer<typeof citySchema>;
export type Diet = z.infer<typeof dietSchema>;
export type Allergen = z.infer<typeof allergenSchema>;

export type SearchRestaurantsInput = z.infer<
  typeof searchRestaurantsSchema
>;

export type GetMenuInput = z.infer<typeof getMenuSchema>;
export type AddToCartInput = z.infer<typeof addToCartSchema>;
export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;
export type UserProfileInput = z.infer<typeof profileSchema>;
export type AddressInput = z.infer<typeof addressSchema>;
