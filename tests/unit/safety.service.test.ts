import { describe, expect, it } from "vitest";

import {
  assertDishAllowed,
  checkCartBudget,
  SafetyViolationError,
} from "@/lib/domain/safety.service";

const chickenDish = {
  id: "D0001",
  restaurant_id: "R001",
  name: "Chicken Curry (Regular)",
  veg_type: "nonveg",
  jain_friendly: false,
  spice_level: 3,
  allergens: ["dairy"],
  price: 320,
  prep_minutes: 25,
  rating: 4.6,
} as never;

describe("order safety constraints", () => {
  it("rejects a dish that conflicts with the selected diet", () => {
    expect(() =>
      assertDishAllowed(chickenDish, { diet: "veg", allergens: [] })
    ).toThrow(SafetyViolationError);
    expect(() =>
      assertDishAllowed(chickenDish, { diet: "veg", allergens: [] })
    ).toThrow(/^SafetyViolationError:|^DIET_VIOLATION:|DIET_VIOLATION:/);
  });

  it("rejects a dish that includes a declared allergen", () => {
    expect(() =>
      assertDishAllowed(chickenDish, { diet: "any", allergens: ["dairy"] })
    ).toThrow(/ALLERGEN_VIOLATION:.*restricted allergen/i);
  });

  it("requires explicit confirmation above the hard ₹2,000 limit", () => {
    expect(
      checkCartBudget(2000, { diet: "any", allergens: [], defaultBudget: null })
        .requiresConfirmation
    ).toBe(false);
    expect(
      checkCartBudget(2000.01, { diet: "any", allergens: [], defaultBudget: null })
        .requiresConfirmation
    ).toBe(true);
  });
});
