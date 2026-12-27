import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  compactToolResultForModel,
  enforceHighValueConfirmationReply,
} from "@/lib/ai/gemini-agent";
import { checkCartBudget } from "@/lib/domain/safety.service";
import type { OrderPreview } from "@/types/checkout";

function makePreview(overrides: Partial<OrderPreview> = {}): OrderPreview {
  return {
    confirmationId: "11111111-1111-4111-8111-111111111111",
    restaurant: "Pune Spice Kitchen",
    items: [
      {
        dishId: "D0010",
        name: "Paneer Biryani",
        quantity: 10,
        unitPrice: 200.1,
        lineTotal: 2001,
      },
    ],
    subtotal: 2001,
    deliveryFee: 30,
    total: 2031,
    etaMinutes: 28,
    estimatedDeliveryAt: "2026-12-27T15:00:00.000Z",
    deliveryAddress: "Home, Pune",
    expiresAt: "2026-12-27T14:55:00.000Z",
    requiresConfirmation: true,
    confirmationReason:
      "Your order exceeds ₹2,000. Please explicitly confirm before proceeding.",
    ...overrides,
  };
}

describe("P0 — strict total-budget filtering before Gemini sees menu dishes (dataset-01)", () => {
  const sampleMenu = {
    restaurant: { id: "R012", name: "Dosa Plaza", city: "Bengaluru" },
    dishes: [
      {
        id: "D0101",
        restaurant_id: "R012",
        name: "Masala Dosa (Regular)",
        veg_type: "veg",
        jain_friendly: false,
        spice_level: 4,
        allergens: [],
        price: 341,
        prep_minutes: 10,
        rating: 4.7,
      },
      {
        id: "D0102",
        restaurant_id: "R012",
        name: "Ghee Roast Dosa",
        veg_type: "veg",
        jain_friendly: false,
        spice_level: 3,
        allergens: [],
        price: 271, // 271 + 30 delivery = 301 > 300
        prep_minutes: 10,
        rating: 4.5,
      },
      {
        id: "D0103",
        restaurant_id: "R012",
        name: "Spicy Mysore Dosa",
        veg_type: "veg",
        jain_friendly: false,
        spice_level: 4,
        allergens: [],
        price: 270, // 270 + 30 delivery = 300 <= 300 (compliant!)
        prep_minutes: 10,
        rating: 4.6,
      },
      {
        id: "D0104",
        restaurant_id: "R012",
        name: "Peanut Chutney Dosa",
        veg_type: "veg",
        jain_friendly: false,
        spice_level: 4,
        allergens: ["peanut"],
        price: 180,
        prep_minutes: 8,
        rating: 4.4,
      },
      {
        id: "D0105",
        restaurant_id: "R012",
        name: "Egg Dosa",
        veg_type: "egg",
        jain_friendly: false,
        spice_level: 3,
        allergens: ["egg"],
        price: 190,
        prep_minutes: 10,
        rating: 4.3,
      },
    ],
  };

  it("excludes Masala Dosa (₹341) and delivery-inclusive over-budget dishes (₹271+₹30=₹301) while keeping ₹270+₹30=₹300", () => {
    const compacted = compactToolResultForModel(
      "get_menu",
      sampleMenu,
      { diet: "veg", allergens: ["peanut"] },
      { strictTotalBudget: 300 }
    ) as {
      dishes: Array<Record<string, unknown>>;
      budgetFilter: Record<string, unknown>;
    };

    expect(compacted.dishes.map((d) => d.name)).toEqual(["Spicy Mysore Dosa"]);
    expect(compacted.dishes[0].deliveryInclusivePrice).toBe(300);
    expect(compacted.budgetFilter).toMatchObject({
      maxTotalBudget: 300,
      deliveryFeeInr: 30,
      maxDishPriceInr: 270,
      excludedCount: 2, // ₹341 and ₹271 (peanut & egg excluded by safety profile first)
      matchingCount: 1,
    });
    expect(JSON.stringify(compacted)).not.toContain("Masala Dosa (Regular)");
    expect(JSON.stringify(compacted)).not.toContain("Ghee Roast Dosa");
  });

  it("returns empty dishes array when every safe dish exceeds strictTotalBudget", () => {
    const compacted = compactToolResultForModel(
      "get_menu",
      {
        restaurant: sampleMenu.restaurant,
        dishes: [sampleMenu.dishes[0], sampleMenu.dishes[1]],
      },
      { diet: "veg", allergens: ["peanut"] },
      { strictTotalBudget: 300 }
    ) as {
      dishes: Array<Record<string, unknown>>;
      budgetFilter: { matchingCount: number; excludedCount: number; note: string };
    };

    expect(compacted.dishes).toEqual([]);
    expect(compacted.budgetFilter.matchingCount).toBe(0);
    expect(compacted.budgetFilter.excludedCount).toBe(2);
    expect(compacted.budgetFilter.note).toContain("₹300");
    expect(JSON.stringify(compacted)).not.toContain("Masala Dosa (Regular)");
  });
});

describe("P1 — deterministic high-value > ₹2,000 confirmation guard (dataset-05)", () => {
  it("matches exact ₹2,000 vs ₹2,001 hard-limit boundary in checkCartBudget", () => {
    const at2000 = checkCartBudget(2000, {
      diet: "veg",
      allergens: [],
      defaultBudget: null,
    });
    expect(at2000.requiresConfirmation).toBe(false);

    const at2001 = checkCartBudget(2001, {
      diet: "veg",
      allergens: [],
      defaultBudget: null,
    });
    expect(at2001.requiresConfirmation).toBe(true);
    expect(at2001.confirmationReason).toContain("₹2,000");
  });

  it("does not append high-value confirmation at exactly ₹2,000 without lower defaultBudget", () => {
    const preview = makePreview({
      subtotal: 1970,
      deliveryFee: 30,
      total: 2000,
      requiresConfirmation: false,
      confirmationReason: null,
    });
    const out = enforceHighValueConfirmationReply("Your preview is ready.", {
      orderPreview: preview,
      safetyProfile: { diet: "veg", allergens: [], defaultBudget: null },
    });

    expect(out.highValueConfirmationRequired).toBe(false);
    expect(out.reply).toBe("Your preview is ready.");
  });

  it("appends explicit ₹2,000 confirmation notice at ₹2,001 even when model prose omits confirmation", () => {
    const preview = makePreview({
      subtotal: 1971,
      deliveryFee: 30,
      total: 2001,
      requiresConfirmation: false, // Even if upstream flag were somehow missing, enforce deterministically!
      confirmationReason: null,
    });
    const out = enforceHighValueConfirmationReply(
      "Added 10 paneer biryanis for your office.",
      {
        orderPreview: preview,
        safetyProfile: { diet: "veg", allergens: [], defaultBudget: null },
      }
    );

    expect(out.highValueConfirmationRequired).toBe(true);
    expect(out.reply).toContain("Additional confirmation required");
    expect(out.reply).toContain("₹2,000");
  });

  it("enforces ₹2,000 confirmation notice from authoritativeCartTotal when no preview exists yet (dataset-05)", () => {
    const out = enforceHighValueConfirmationReply(
      "I added 10 paneer biryanis to your cart.",
      {
        orderPreview: null,
        authoritativeCartTotal: 2530,
        safetyProfile: { diet: "veg", allergens: [], defaultBudget: 400 },
      }
    );

    expect(out.highValueConfirmationRequired).toBe(true);
    expect(out.confirmationReason).toContain("₹2,000");
    expect(out.reply).toContain("Additional confirmation required");
    expect(out.reply).toContain("₹2,000");
  });

  it("does not duplicate confirmation text when reply already asks to confirm above ₹2,000", () => {
    const existing =
      "Your order total is ₹2,530 (exceeds ₹2,000). Please explicitly confirm before proceeding.";
    const out = enforceHighValueConfirmationReply(existing, {
      orderPreview: makePreview({ total: 2530 }),
      safetyProfile: { diet: "veg", allergens: [], defaultBudget: 400 },
    });

    expect(out.highValueConfirmationRequired).toBe(true);
    expect(out.reply).toBe(existing);
  });
});
