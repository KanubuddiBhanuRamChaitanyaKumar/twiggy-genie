import type { OrderPreview } from "@/types/checkout";

export type GenieMessage = {
  role: "user" | "assistant";
  text: string;
};

export type GenieToolEvent = {
  name: string;
  status: "ok" | "error" | "approval_required";
  summary: string;
};

export type GeniePendingApproval =
  | {
      type: "place_order";
      confirmationId: string;
      reason: string;
    }
  | {
      type: "cancel_order";
      orderId: string;
      reason: string;
    }
  | {
      type: "replace_cart";
      dishId: string;
      quantity: number;
      targetDishName: string;
      targetRestaurantId: string;
      targetRestaurantName: string;
      currentRestaurantName: string;
      currentItemCount: number;
      currentItemsSummary: string[];
      reason: string;
    };

export type GenieAddressHint = {
  id: string;
  label: string | null;
  city: string;
  isDefault: boolean;
};

export type GenieActiveCartHint = {
  restaurantId: string;
  restaurantName: string;
  restaurantCity?: string;
  itemCount: number;
};

export type GenieRestaurantMemory = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  priceBand: number;
  isOpen: boolean;
};

export type GenieDishMemory = {
  id: string;
  restaurantId: string;
  restaurantName: string;
  name: string;
  price: number;
  rating: number;
  spiceLevel: number;
  vegType: string;
  jainFriendly: boolean;
  prepMinutes: number;
};

export type GenieSessionMemory = {
  lastRestaurants?: GenieRestaurantMemory[];
  lastDishes?: GenieDishMemory[];
  activeRestaurantId?: string;
  activeRestaurantName?: string;
  activeDishId?: string;
  activeDishName?: string;
  lastListKind?: "restaurants" | "dishes";
  activeOrderId?: string;
};

export type GenieAgentMetrics = {
  turnsUsed: number;
  toolCallsExecuted: number;
  duplicateCallsBlocked: number;
  budgetLimited: boolean;
  synthesizedFallback: boolean;
  durationMs: number;
};

export type GenieChatRequest = {
  messages: GenieMessage[];
  stream?: boolean;
  context?: {
    city?: string;
    selectedAddressId?: string;
    addresses?: GenieAddressHint[];
    activeCart?: GenieActiveCartHint;
    sessionMemory?: GenieSessionMemory;
  };
};

export type GenieStreamEvent =
  | { type: "status"; message: string }
  | {
      type: "tool";
      phase: "start" | "result";
      name: string;
      status?: GenieToolEvent["status"];
      summary: string;
    }
  | { type: "delta"; text: string }
  | { type: "done"; payload: GenieChatResponse }
  | { type: "error"; error: string };

export type GenieChatResponse = {
  success: true;
  reply: string;
  model: string;
  toolEvents: GenieToolEvent[];
  orderPreview: OrderPreview | null;
  pendingApprovals: GeniePendingApproval[];
  cartChanged: boolean;
  activeOrderId: string | null;
  sessionMemory?: GenieSessionMemory;
  metrics?: GenieAgentMetrics;
};

export type GenieStatusResponse = {
  configured: boolean;
  model: string;
};
