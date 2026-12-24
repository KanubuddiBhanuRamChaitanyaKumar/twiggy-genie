import { getCuisineTheme } from "@/lib/catalog-meta";
import type { CuisineThemeKey } from "@/types/catalog";

/**
 * Curated cuisine-authentic restaurant banner pools (local verified assets only).
 * South Indian, Chinese, and North Indian have 2 distinct verified photos each;
 * the remaining 5 cuisines use 1 verified cuisine photo until additional quota
 * is available to generate further variants.
 */
const RESTAURANT_IMAGE_POOLS: Partial<Record<CuisineThemeKey, readonly string[]>> = {
  "south-indian": [
    "/images/discover/cuisines/south-indian.jpg",
    "/images/restaurants/south-indian-2.jpg",
  ],
  chinese: [
    "/images/discover/cuisines/chinese.jpg",
    "/images/restaurants/chinese-2.jpg",
  ],
  "north-indian": [
    "/images/discover/cuisines/north-indian.jpg",
    "/images/discover/hero-feast.jpg",
  ],
  biryani: ["/images/discover/cuisines/biryani.jpg"],
  "street-food": ["/images/discover/cuisines/street-food.jpg"],
  healthy: ["/images/discover/cuisines/healthy.jpg"],
  seafood: ["/images/discover/cuisines/seafood.jpg"],
  desserts: ["/images/discover/cuisines/desserts.jpg"],
};

function stableIndex(seed: string, poolSize: number): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash % poolSize;
}

/**
 * Returns a deterministic, cuisine-authentic local banner path for a restaurant
 * so the same restaurant displays the same photo on both Discover and MenuHeader.
 * Returns null for unknown cuisines so callers fall back to the tonal wash + icon.
 */
export function getRestaurantImage(restaurant: {
  id: string;
  cuisine: string | null | undefined;
}): string | null {
  const theme = getCuisineTheme(restaurant.cuisine);
  const pool = RESTAURANT_IMAGE_POOLS[theme.key];
  if (!pool || pool.length === 0) {
    return null;
  }
  if (pool.length === 1) {
    return pool[0];
  }
  return pool[stableIndex(restaurant.id, pool.length)];
}
