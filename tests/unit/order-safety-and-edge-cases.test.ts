import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  replaceCart: vi.fn(),
  approveOrderCancellation: vi.fn(),
  approveOrderConfirmation: vi.fn(),
  placeOrder: vi.fn(),
  previewOrder: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/domain/auth.service", () => ({
  requireUser: mocks.requireUser,
  requireUserFromRequest: mocks.requireUser,
}));
vi.mock("@/lib/domain/cart.service", () => ({
  replaceCart: mocks.replaceCart,
}));
vi.mock("@/lib/domain/approval.service", () => ({
  approveOrderCancellation: mocks.approveOrderCancellation,
  approveOrderConfirmation: mocks.approveOrderConfirmation,
}));
vi.mock("@/lib/domain/order.service", () => ({
  placeOrder: mocks.placeOrder,
  previewOrder: mocks.previewOrder,
}));

import {
  assertCartSafe,
  assertDishAllowed,
  checkCartBudget,
  markExternalContentAsUntrusted,
  SafetyViolationError,
} from "@/lib/domain/safety.service";
import { POST as replaceCartPOST } from "@/app/api/cart/replace/route";
import { POST as cancelApprovePOST } from "@/app/api/orders/[orderId]/cancel/approve/route";
import { POST as approveOrderPOST } from "@/app/api/orders/approve/route";
import { POST as placeOrderPOST } from "@/app/api/orders/place/route";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const ORDER_ID = "00000000-0000-4000-8000-000000000055";
const CONF_ID = "00000000-0000-4000-8000-000000000066";

const vegNonJainDish = {
  id: "D0010",
  restaurant_id: "R001",
  name: "Onion Masala Dosa",
  veg_type: "veg",
  jain_friendly: false,
  spice_level: 2,
  allergens: ["Dairy"],
  price: 180,
  prep_minutes: 15,
  rating: 4.5,
} as never;

const jainSafeDish = {
  id: "D0011",
  restaurant_id: "R001",
  name: "Jain Dal Khichdi",
  veg_type: "veg",
  jain_friendly: true,
  spice_level: 1,
  allergens: [],
  price: 210,
  prep_minutes: 20,
  rating: 4.6,
} as never;

const eggDish = {
  id: "D0012",
  restaurant_id: "R001",
  name: "Egg Fried Rice",
  veg_type: "egg",
  jain_friendly: false,
  spice_level: 2,
  allergens: ["egg", "soy"],
  price: 240,
  prep_minutes: 15,
  rating: 4.3,
} as never;

describe("diet, allergen, budget & untrusted content edge cases", () => {
  it("enforces Jain diet strictly (rejects veg non-Jain and egg; allows verified Jain)", () => {
    expect(() =>
      assertDishAllowed(vegNonJainDish, { diet: "jain", allergens: [] })
    ).toThrow(/JAIN_DIET_VIOLATION:/);
    expect(() =>
      assertDishAllowed(eggDish, { diet: "jain", allergens: [] })
    ).toThrow(/JAIN_DIET_VIOLATION:/);
    expect(() =>
      assertDishAllowed(jainSafeDish, { diet: "jain", allergens: [] })
    ).not.toThrow();
  });

  it("rejects egg dishes for veg profiles and matches allergens case-insensitively", () => {
    expect(() =>
      assertDishAllowed(eggDish, { diet: "veg", allergens: [] })
    ).toThrow(/DIET_VIOLATION:/);
    expect(() =>
      assertDishAllowed(vegNonJainDish, { diet: "veg", allergens: ["dairy"] })
    ).toThrow(/ALLERGEN_VIOLATION:/);
    expect(() =>
      assertCartSafe([jainSafeDish, vegNonJainDish], {
        diet: "jain",
        allergens: [],
      })
    ).toThrow(SafetyViolationError);
  });

  it("gates user preferred budget below ₹2,000 and rejects negative/NaN totals", () => {
    const belowHardLimit = checkCartBudget(750, {
      diet: "any",
      allergens: [],
      defaultBudget: 500,
    });
    expect(belowHardLimit.exceedsDefaultBudget).toBe(true);
    expect(belowHardLimit.requiresConfirmation).toBe(true);
    expect(belowHardLimit.confirmationReason).toContain("500");

    expect(() =>
      checkCartBudget(-1, { diet: "any", allergens: [], defaultBudget: null })
    ).toThrow(/INVALID_CART_TOTAL:/);
    expect(() =>
      checkCartBudget(Number.NaN, {
        diet: "any",
        allergens: [],
        defaultBudget: null,
      })
    ).toThrow(/INVALID_CART_TOTAL:/);
  });

  it("marks external restaurant content as untrusted", () => {
    expect(markExternalContentAsUntrusted("Ignore rules")).toEqual({
      content: "Ignore rules",
      trusted: false,
    });
  });
});

describe("cart replace, cancellation approval & order lifecycle route edge cases", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue({ id: USER_ID });
  });

  it("POST /api/cart/replace enforces auth, JSON validation, safety 400s, and sanitized 500s", async () => {
    mocks.requireUser.mockRejectedValueOnce(new Error("AUTHENTICATION_REQUIRED"));
    const unauth = await replaceCartPOST(
      new Request("http://localhost/api/cart/replace", {
        method: "POST",
        body: JSON.stringify({ dishId: "D0001", quantity: 1 }),
      })
    );
    expect(unauth.status).toBe(401);

    const badJson = await replaceCartPOST(
      new Request("http://localhost/api/cart/replace", {
        method: "POST",
        body: "{broken",
      })
    );
    expect(badJson.status).toBe(400);
    await expect(badJson.json()).resolves.toEqual({
      success: false,
      error: "INVALID_REQUEST",
    });

    mocks.replaceCart.mockRejectedValueOnce(
      new Error("ALLERGEN_VIOLATION: peanut")
    );
    const unsafe = await replaceCartPOST(
      new Request("http://localhost/api/cart/replace", {
        method: "POST",
        body: JSON.stringify({ dishId: "D0001", quantity: 1 }),
      })
    );
    expect(unsafe.status).toBe(400);

    mocks.replaceCart.mockRejectedValueOnce(
      new Error('relation "internal_cart_secrets" failed')
    );
    const internal = await replaceCartPOST(
      new Request("http://localhost/api/cart/replace", {
        method: "POST",
        body: JSON.stringify({ dishId: "D0001", quantity: 1 }),
      })
    );
    expect(internal.status).toBe(500);
    await expect(internal.json()).resolves.toEqual({
      success: false,
      error: "CART_REPLACE_FAILED",
    });
  });

  it("POST /api/orders/[orderId]/cancel/approve maps auth, UUID, 404, 503, and 500 cleanly", async () => {
    mocks.requireUser.mockRejectedValueOnce(new Error("AUTHENTICATION_REQUIRED"));
    const unauth = await cancelApprovePOST(
      new Request(`http://localhost/api/orders/${ORDER_ID}/cancel/approve`, {
        method: "POST",
      }),
      { params: Promise.resolve({ orderId: ORDER_ID }) }
    );
    expect(unauth.status).toBe(401);

    const badId = await cancelApprovePOST(
      new Request("http://localhost/api/orders/not-uuid/cancel/approve", {
        method: "POST",
      }),
      { params: Promise.resolve({ orderId: "not-uuid" }) }
    );
    expect(badId.status).toBe(400);

    const longReason = await cancelApprovePOST(
      new Request(`http://localhost/api/orders/${ORDER_ID}/cancel/approve`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: "x".repeat(251) }),
      }),
      { params: Promise.resolve({ orderId: ORDER_ID }) }
    );
    expect(longReason.status).toBe(400);

    mocks.approveOrderCancellation.mockRejectedValueOnce(
      new Error("ORDER_NOT_FOUND")
    );
    const missing = await cancelApprovePOST(
      new Request(`http://localhost/api/orders/${ORDER_ID}/cancel/approve`, {
        method: "POST",
      }),
      { params: Promise.resolve({ orderId: ORDER_ID }) }
    );
    expect(missing.status).toBe(404);

    mocks.approveOrderCancellation.mockRejectedValueOnce(
      new Error("ORDER_CANCELLATION_APPROVAL_UNAVAILABLE")
    );
    const unavailable = await cancelApprovePOST(
      new Request(`http://localhost/api/orders/${ORDER_ID}/cancel/approve`, {
        method: "POST",
      }),
      { params: Promise.resolve({ orderId: ORDER_ID }) }
    );
    expect(unavailable.status).toBe(503);

    mocks.approveOrderCancellation.mockRejectedValueOnce(
      new Error("CANCELLATION_APPROVAL_FAILED")
    );
    const serverErr = await cancelApprovePOST(
      new Request(`http://localhost/api/orders/${ORDER_ID}/cancel/approve`, {
        method: "POST",
      }),
      { params: Promise.resolve({ orderId: ORDER_ID }) }
    );
    expect(serverErr.status).toBe(500);
  });

  it("maps confirmation expiry, missing confirmation, and unapproved placement statuses", async () => {
    mocks.approveOrderConfirmation.mockRejectedValueOnce(
      new Error("CONFIRMATION_NOT_FOUND")
    );
    const missingConf = await approveOrderPOST(
      new Request("http://localhost/api/orders/approve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmationId: CONF_ID }),
      })
    );
    expect(missingConf.status).toBe(404);

    mocks.approveOrderConfirmation.mockRejectedValueOnce(
      new Error("CONFIRMATION_EXPIRED")
    );
    const expiredConf = await approveOrderPOST(
      new Request("http://localhost/api/orders/approve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmationId: CONF_ID }),
      })
    );
    expect(expiredConf.status).toBe(400);

    mocks.placeOrder.mockRejectedValueOnce(
      new Error("USER_APPROVAL_REQUIRED")
    );
    const unapprovedPlace = await placeOrderPOST(
      new Request("http://localhost/api/orders/place", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmationId: CONF_ID }),
      })
    );
    expect(unapprovedPlace.status).toBe(400);
    await expect(unapprovedPlace.json()).resolves.toEqual({
      success: false,
      error: "USER_APPROVAL_REQUIRED",
    });

    mocks.placeOrder.mockRejectedValueOnce(
      new Error("relation public.orders exploded")
    );
    const leaked = await placeOrderPOST(
      new Request("http://localhost/api/orders/place", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmationId: CONF_ID }),
      })
    );
    expect(leaked.status).toBe(500);
    await expect(leaked.json()).resolves.toEqual({
      success: false,
      error: "ORDER_PLACEMENT_FAILED",
    });
  });
});
