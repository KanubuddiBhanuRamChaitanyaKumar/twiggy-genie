import {
  Bean,
  ChefHat,
  CircleAlert,
  Coffee,
  CookingPot,
  Croissant,
  Egg,
  Fish,
  Flame,
  IceCreamBowl,
  Milk,
  Nut,
  Salad,
  Sandwich,
  Shell,
  Soup,
  UtensilsCrossed,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import type { CuisineThemeKey } from "@/types/catalog";

/** Exact 8 cuisines supported by the Twiggy Genie dataset (exact match required by backend). */
export const SUPPORTED_CUISINES = [
  "South Indian",
  "Chinese",
  "Street Food",
  "Healthy",
  "North Indian",
  "Seafood",
  "Biryani",
  "Desserts",
] as const;

export type SupportedCuisine = (typeof SUPPORTED_CUISINES)[number];

export interface CuisineTheme {
  key: CuisineThemeKey;
  background: string;
  ink: string;
  icon: LucideIcon;
  image?: string;
}

/** Tonal cuisine themes: soft wash + deep legible ink + Lucide icon + curated category photo. */
export const CUISINE_THEMES: Record<CuisineThemeKey, CuisineTheme> = {
  "south-indian": {
    key: "south-indian",
    background: "#F5EBD6",
    ink: "#855A1C",
    icon: CookingPot,
    image: "/images/discover/cuisines/south-indian.jpg",
  },
  chinese: {
    key: "chinese",
    background: "#F2ECE0",
    ink: "#7C4F1D",
    icon: Soup,
    image: "/images/discover/cuisines/chinese.jpg",
  },
  "street-food": {
    key: "street-food",
    background: "#F3EED9",
    ink: "#765B1A",
    icon: Sandwich,
    image: "/images/discover/cuisines/street-food.jpg",
  },
  healthy: {
    key: "healthy",
    background: "#E4F1E8",
    ink: "#103D2C",
    icon: Salad,
    image: "/images/discover/cuisines/healthy.jpg",
  },
  "north-indian": {
    key: "north-indian",
    background: "#FBE8DE",
    ink: "#9C472B",
    icon: ChefHat,
    image: "/images/discover/cuisines/north-indian.jpg",
  },
  seafood: {
    key: "seafood",
    background: "#E1EFE8",
    ink: "#1D6A55",
    icon: Fish,
    image: "/images/discover/cuisines/seafood.jpg",
  },
  biryani: {
    key: "biryani",
    background: "#F6E9D8",
    ink: "#8A4B1B",
    icon: Flame,
    image: "/images/discover/cuisines/biryani.jpg",
  },
  desserts: {
    key: "desserts",
    background: "#F6E8ED",
    ink: "#8A3E56",
    icon: IceCreamBowl,
    image: "/images/discover/cuisines/desserts.jpg",
  },
  neutral: {
    key: "neutral",
    background: "#F1F0E9",
    ink: "#535E55",
    icon: UtensilsCrossed,
  },
};

const CUISINE_LOOKUP: Record<string, CuisineThemeKey> = {
  "south indian": "south-indian",
  chinese: "chinese",
  "street food": "street-food",
  healthy: "healthy",
  "north indian": "north-indian",
  seafood: "seafood",
  biryani: "biryani",
  desserts: "desserts",
};

export function getCuisineTheme(cuisine: string | null | undefined): CuisineTheme {
  const normalized = cuisine?.trim().toLowerCase() ?? "";
  const key = CUISINE_LOOKUP[normalized] ?? "neutral";
  return CUISINE_THEMES[key];
}

/** Human-readable spice labels matching dataset spice_level (0–5). */
export const SPICE_LABELS: Record<number, string> = {
  0: "No heat",
  1: "Mild",
  2: "Medium",
  3: "Spicy",
  4: "Very spicy",
  5: "Fiery",
};

export function getSpiceLabel(level: number | null | undefined): string {
  const clamped = Math.min(5, Math.max(0, Math.round(Number(level ?? 0))));
  return SPICE_LABELS[clamped] ?? "No heat";
}

export interface AllergenMeta {
  label: string;
  icon: LucideIcon;
}

/** Mapped strictly to the 7 real dataset/Supabase allergen keys. */
export const ALLERGEN_META: Record<string, AllergenMeta> = {
  dairy: { label: "Dairy", icon: Milk },
  egg: { label: "Egg", icon: Egg },
  gluten: { label: "Gluten", icon: Wheat },
  peanut: { label: "Peanut", icon: Nut },
  shellfish: { label: "Shellfish", icon: Shell },
  soy: { label: "Soy", icon: Bean },
  tree_nut: { label: "Tree nut", icon: Nut },
};

export function getAllergenMeta(allergen: string): AllergenMeta {
  const normalized = allergen.trim().toLowerCase();
  if (ALLERGEN_META[normalized]) {
    return ALLERGEN_META[normalized];
  }
  const readable = normalized
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
  return {
    label: readable || "Unknown",
    icon: CircleAlert,
  };
}

/** Purely visual Lucide icon picker derived from real dish/cuisine fields. */
export function getDishGlyph(
  dishName: string,
  vegType: string,
  cuisine?: string
): LucideIcon {
  const name = dishName.toLowerCase();

  if (/coffee|tea|chai|latte|shake|lassi|juice/.test(name)) return Coffee;
  if (/cake|brownie|gulab|jamun|halwa|kheer|ice cream|kulfi|dessert|payasam|pudding|tart/.test(name)) {
    return IceCreamBowl;
  }
  if (/dosa|idli|uttapam|upma|pongal|vada/.test(name)) return CookingPot;
  if (/parotta|paratha|naan|roti|kulcha|bun|toast|bread/.test(name)) return Croissant;
  if (/sandwich|burger|roll|wrap|chaat|pav|vada pav|bhel/.test(name)) return Sandwich;
  if (/salad|bowl|sprout|quinoa|smoothie/.test(name)) return Salad;
  if (/fish|prawn|shrimp|crab|seafood|calamari/.test(name)) return Fish;
  if (/biryani|pulao|tikka|tandoori|kebab|chilli|schezwan/.test(name)) return Flame;
  if (/egg|omelette|bhurji/.test(name) || vegType === "egg") return Egg;

  return getCuisineTheme(cuisine).icon;
}
