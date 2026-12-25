import { describe, expect, it } from "vitest";

import {
  buildOutOfRangeOrdinalReply,
  isGenericPronounAddRequest,
  isHungerDiscoveryRequest,
  normalizeGeminiContents,
  resolveDishMention,
} from "@/lib/ai/reference-guards";
import type { GenieDishMemory, GenieRestaurantMemory } from "@/types/genie";

const vegNoodles: GenieDishMemory[] = [
  {
    id: "D0101",
    restaurantId: "R001",
    restaurantName: "Wok Test",
    name: "Veg Hakka Noodles (Regular)",
    price: 180,
    rating: 4.5,
    spiceLevel: 2,
    vegType: "veg",
    jainFriendly: false,
    prepMinutes: 15,
  },
  {
    id: "D0102",
    restaurantId: "R001",
    restaurantName: "Wok Test",
    name: "Veg Hakka Noodles (Combo)",
    price: 260,
    rating: 4.6,
    spiceLevel: 2,
    vegType: "veg",
    jainFriendly: false,
    prepMinutes: 20,
  },
];

describe("conversation reference guards", () => {
  it("never substitutes an unavailable requested variant", () => {
    expect(resolveDishMention("Add small Veg Hakka Noodles", vegNoodles)).toMatchObject({
      kind: "ambiguous",
      unavailableVariant: "Small",
      candidates: vegNoodles,
    });
  });

  it("requires a real selector before a pronoun-only add request can mutate a cart", () => {
    expect(isGenericPronounAddRequest("Let's get that")).toBe(true);
    expect(isGenericPronounAddRequest("1. Let's get that")).toBe(false);
  });

  it("explains an ordinal that is outside the remembered restaurant list", () => {
    const restaurants: GenieRestaurantMemory[] = [
      {
        id: "R001",
        name: "Spice Garden",
        city: "Bengaluru",
        cuisine: "South Indian",
        rating: 4.6,
        priceBand: 2,
        isOpen: true,
      },
    ];

    expect(
      buildOutOfRangeOrdinalReply({
        target: "restaurants",
        ordinal: 2,
        restaurants,
        dishes: [],
      })
    ).toContain("There isn't a #2 option");
  });

  it("does not trigger hunger discovery on negated hunger statements", () => {
    expect(isHungerDiscoveryRequest("I'm starving")).toBe(true);
    expect(isHungerDiscoveryRequest("I'm not hungry, cancel my order")).toBe(false);
    expect(isHungerDiscoveryRequest("not starving anymore")).toBe(false);
  });

  it("merges consecutive provider turns without losing their parts", () => {
    expect(
      normalizeGeminiContents([
        { role: "user" as const, parts: [{ text: "first" }] },
        { role: "user" as const, parts: [{ text: "second" }] },
        { role: "model" as const, parts: [{ text: "answer" }] },
      ])
    ).toEqual([
      { role: "user", parts: [{ text: "first" }, { text: "second" }] },
      { role: "model", parts: [{ text: "answer" }] },
    ]);
  });
});
