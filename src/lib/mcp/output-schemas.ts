import { z } from "zod";

/**
 * MCP outputSchema definitions matching the exact runtime payloads returned
 * by each of the 8 registered Twiggy Genie MCP tools.
 */

export const restaurantOutputSchema = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string(),
  cuisine: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  rating: z.number(),
  open_hours: z.string(),
  is_open: z.boolean(),
  price_band: z.number(),
  estimatedEtaMinutes: z.number().optional(),
  descriptionUntrusted: z.object({
    content: z.string(),
    trusted: z.literal(false),
  }),
});

export const searchRestaurantsOutputSchema = z.object({
  restaurants: z.array(restaurantOutputSchema),
  pagination: z.object({
    total: z.number().int(),
    limit: z.number().int(),
    offset: z.number().int(),
    hasMore: z.boolean(),
  }),
});

export const dishOutputSchema = z.object({
  id: z.string(),
  restaurant_id: z.string(),
  name: z.string(),
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  spice_level: z.number(),
  allergens: z.array(z.string()),
  price: z.number(),
  prep_minutes: z.number(),
  rating: z.number(),
});

export const getMenuOutputSchema = z.object({
  restaurant: z.object({
    id: z.string(),
    name: z.string(),
    city: z.string(),
    cuisine: z.string(),
    is_open: z.boolean(),
  }),
  dishes: z.array(dishOutputSchema),
  total: z.number().int(),
});

export const cartItemOutputSchema = z.object({
  id: z.string(),
  cart_id: z.string(),
  dish_id: z.string(),
  quantity: z.number().int(),
  unit_price: z.number(),
  name: z.string(),
  veg_type: z.string(),
  allergens: z.array(z.string()),
  line_total: z.number(),
});

export const cartOutputSchema = z.object({
  cartId: z.string(),
  restaurantId: z.string(),
  restaurantName: z.string(),
  items: z.array(cartItemOutputSchema),
  itemCount: z.number().int(),
  subtotal: z.number(),
});

export const previewOrderOutputSchema = z.object({
  confirmationId: z.string().uuid(),
  expiresAt: z.string(),
  restaurant: z.string(),
  items: z.array(
    z.object({
      dishId: z.string(),
      name: z.string(),
      quantity: z.number().int(),
      unitPrice: z.number(),
      lineTotal: z.number(),
    })
  ),
  subtotal: z.number(),
  deliveryFee: z.number(),
  total: z.number(),
  etaMinutes: z.number(),
  estimatedDeliveryAt: z.string(),
  deliveryAddress: z.string(),
  requiresConfirmation: z.boolean(),
  confirmationReason: z.string().nullable(),
});

export const orderMutationOutputSchema = z.object({
  orderId: z.string().uuid(),
  status: z.string(),
});

export const trackOrderOutputSchema = z.object({
  order: z.object({
    id: z.string(),
    restaurant_id: z.string(),
    status: z.string(),
    subtotal: z.number(),
    delivery_fee: z.number(),
    total_amount: z.number(),
    estimated_delivery: z.string().nullable(),
    created_at: z.string(),
    updated_at: z.string(),
  }),
  events: z.array(
    z.object({
      previous_status: z.string().nullable(),
      new_status: z.string(),
      event_source: z.string(),
      created_at: z.string(),
    })
  ),
});
