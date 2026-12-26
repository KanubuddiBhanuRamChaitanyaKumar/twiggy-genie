export const SUPPORTED_CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;

export type SupportedCity = (typeof SUPPORTED_CITIES)[number];

export const ALLERGEN_OPTIONS = [
  { value: "dairy", label: "Dairy" },
  { value: "egg", label: "Egg" },
  { value: "gluten", label: "Gluten" },
  { value: "peanut", label: "Peanut" },
  { value: "shellfish", label: "Shellfish" },
  { value: "soy", label: "Soy" },
  { value: "tree_nut", label: "Tree nut" },
] as const;

export const DIET_OPTIONS = [
  { value: "any", label: "Any preference" },
  { value: "veg", label: "Vegetarian" },
  { value: "eggetarian", label: "Eggetarian" },
  { value: "nonveg", label: "Non-vegetarian" },
  { value: "jain", label: "Jain" },
] as const;

export const ORDER_STATUS_META = {
  PLACED: {
    label: "Order placed",
    tone: "success" as const,
  },
  ACCEPTED: {
    label: "Accepted",
    tone: "success" as const,
  },
  CONFIRMED: {
    label: "Confirmed",
    tone: "success" as const,
  },
  PREPARING: {
    label: "Preparing",
    tone: "warning" as const,
  },
  OUT_FOR_DELIVERY: {
    label: "On the way",
    tone: "success" as const,
  },
  DELIVERED: {
    label: "Delivered",
    tone: "success" as const,
  },
  CANCELLED: {
    label: "Cancelled",
    tone: "danger" as const,
  },
} as const;

export type OrderStatusKey = keyof typeof ORDER_STATUS_META;

export const ORDER_PROGRESS_STEPS = [
  {
    key: "CONFIRMED",
    label: "Order confirmed",
    description: "Restaurant accepted your order",
  },
  {
    key: "PREPARING",
    label: "Preparing your food",
    description: "The kitchen is working on your order",
  },
  {
    key: "OUT_FOR_DELIVERY",
    label: "On the way",
    description: "Out for delivery to your address",
  },
  {
    key: "DELIVERED",
    label: "Delivered",
    description: "Enjoy your meal",
  },
] as const;

export const BREAKPOINTS = {
  mobileMax: 639,
  tabletMin: 640,
  tabletMax: 1023,
  desktopMin: 1024,
} as const;
