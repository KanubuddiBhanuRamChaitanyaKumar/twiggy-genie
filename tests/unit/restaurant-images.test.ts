import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  RESTAURANT_IMAGE_MAP,
  getRestaurantImage,
  getRestaurantImageAlt,
} from "@/lib/restaurant-images";

const ALL_RESTAURANT_IDS = Array.from(
  { length: 120 },
  (_, index) => `R${String(index + 1).padStart(3, "0")}`
);

describe("restaurant image accuracy guards", () => {
  it("maps all 120 verified cuisine-matched restaurants and confirms files exist on disk", () => {
    const mappedIds = Object.keys(RESTAURANT_IMAGE_MAP).sort();
    expect(mappedIds).toEqual(ALL_RESTAURANT_IDS);

    const publicDir = path.resolve(process.cwd(), "public");

    for (const id of mappedIds) {
      const entry = RESTAURANT_IMAGE_MAP[id];
      expect(entry.src).toBe(`/images/restaurants/${id}.jpg`);
      expect(entry.alt.length).toBeGreaterThan(20);
      expect(getRestaurantImage({ id, cuisine: "Any" })).toBe(entry.src);

      const filePath = path.join(publicDir, entry.src.replace(/^\//, ""));
      expect(fs.existsSync(filePath)).toBe(true);
    }
  });

  it("uses the existing fallback for unknown or unmapped restaurant IDs", () => {
    expect(getRestaurantImage({ id: "R999", cuisine: "South Indian" })).toBeNull();
    expect(getRestaurantImage({ id: "", cuisine: "Chinese" })).toBeNull();
    expect(
      getRestaurantImageAlt({
        id: "R999",
        name: "Unknown Kitchen",
        cuisine: "North Indian",
      })
    ).toBe("Unknown Kitchen — North Indian cuisine");
  });

  it("never assigns generic cuisine or hero banners or duplicate paths", () => {
    const seen = new Set<string>();
    for (const [id, entry] of Object.entries(RESTAURANT_IMAGE_MAP)) {
      expect(entry.src).toBe(`/images/restaurants/${id}.jpg`);
      expect(entry.src).not.toMatch(/chinese-2|south-indian-2/);
      expect(seen.has(entry.src)).toBe(false);
      seen.add(entry.src);
    }
  });
});
