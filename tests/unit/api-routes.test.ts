import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  listOrders: vi.fn(),
  previewOrder: vi.fn(),
  trackOrder: vi.fn(),
  getOrderItems: vi.fn(),
  cancelOrder: vi.fn(),
  placeOrder: vi.fn(),
  approveOrderConfirmation: vi.fn(),
  deleteAddress: vi.fn(),
  getMenu: vi.fn(),
  searchRestaurants: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/domain/auth.service", () => ({
  requireUser: mocks.requireUser,
  requireUserFromRequest: mocks.requireUser,
}));
vi.mock("@/lib/domain/order.service", () => ({
  listOrders: mocks.listOrders,
  previewOrder: mocks.previewOrder,
  trackOrder: mocks.trackOrder,
  getOrderItems: mocks.getOrderItems,
  cancelOrder: mocks.cancelOrder,
  placeOrder: mocks.placeOrder,
}));
vi.mock("@/lib/domain/approval.service", () => ({
  approveOrderConfirmation: mocks.approveOrderConfirmation,
}));
vi.mock("@/lib/domain/profile.service", () => ({
  createAddress: vi.fn(),
  listAddresses: vi.fn(),
  deleteAddress: mocks.deleteAddress,
  getDefaultAddress: vi.fn(),
}));
vi.mock("@/lib/domain/menu.service", () => ({
  getMenu: mocks.getMenu,
}));
vi.mock("@/lib/domain/restaurant.service", () => ({
  searchRestaurants: mocks.searchRestaurants,
}));

import { GET as listOrdersGET } from "@/app/api/orders/route";
import { POST as previewOrderPOST } from "@/app/api/orders/preview/route";
import { POST as approveOrderPOST } from "@/app/api/orders/approve/route";
import { POST as placeOrderPOST } from "@/app/api/orders/place/route";
import { GET as trackOrderGET } from "@/app/api/orders/[orderId]/track/route";
import { POST as cancelOrderPOST } from "@/app/api/orders/[orderId]/cancel/route";
import { DELETE as deleteAddressDELETE } from "@/app/api/addresses/route";
import { GET as menuGET } from "@/app/api/restaurants/[restaurantId]/menu/route";
import { GET as restaurantsGET } from "@/app/api/restaurants/route";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const VALID_UUID = "00000000-0000-4000-8000-000000000099";

describe("API route auth, validation, and error-sanitization regressions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue({ id: USER_ID });
  });

  it("returns 401 when unauthenticated across protected order endpoints", async () => {
    mocks.requireUser.mockRejectedValue(new Error("AUTHENTICATION_REQUIRED"));

    const rList = await listOrdersGET();
    expect(rList.status).toBe(401);

    const rPreview = await previewOrderPOST(
      new Request("http://localhost/api/orders/preview", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ addressId: VALID_UUID }),
      })
    );
    expect(rPreview.status).toBe(401);

    const rTrack = await trackOrderGET(
      new Request(`http://localhost/api/orders/${VALID_UUID}/track`),
      { params: Promise.resolve({ orderId: VALID_UUID }) }
    );
    expect(rTrack.status).toBe(401);

    const rCancel = await cancelOrderPOST(
      new Request(`http://localhost/api/orders/${VALID_UUID}/cancel`, {
        method: "POST",
      }),
      { params: Promise.resolve({ orderId: VALID_UUID }) }
    );
    expect(rCancel.status).toBe(401);
  });

  it("handles invalid JSON safely on approve and place endpoints", async () => {
    const rApprove = await approveOrderPOST(
      new Request("http://localhost/api/orders/approve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "null",
      })
    );
    expect(rApprove.status).toBe(400);
    await expect(rApprove.json()).resolves.toEqual({
      success: false,
      error: "INVALID_CONFIRMATION_ID",
    });

    const rPlace = await placeOrderPOST(
      new Request("http://localhost/api/orders/place", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "not-json",
      })
    );
    expect(rPlace.status).toBe(400);
    await expect(rPlace.json()).resolves.toEqual({
      success: false,
      error: "INVALID_CONFIRMATION_ID",
    });
  });

  it("validates UUID params and maps missing resources to 404", async () => {
    const rBadAddr = await deleteAddressDELETE(
      new Request("http://localhost/api/addresses?id=not-a-uuid", {
        method: "DELETE",
      })
    );
    expect(rBadAddr.status).toBe(400);
    expect(mocks.deleteAddress).not.toHaveBeenCalled();

    const rBadTrack = await trackOrderGET(
      new Request("http://localhost/api/orders/bad-id/track"),
      { params: Promise.resolve({ orderId: "bad-id" }) }
    );
    expect(rBadTrack.status).toBe(400);
    expect(mocks.trackOrder).not.toHaveBeenCalled();

    mocks.trackOrder.mockRejectedValue(new Error("ORDER_NOT_FOUND"));
    const rMissingOrder = await trackOrderGET(
      new Request(`http://localhost/api/orders/${VALID_UUID}/track`),
      { params: Promise.resolve({ orderId: VALID_UUID }) }
    );
    expect(rMissingOrder.status).toBe(404);

    mocks.getMenu.mockRejectedValue(new Error("RESTAURANT_NOT_FOUND"));
    const rMissingMenu = await menuGET(
      new Request("http://localhost/api/restaurants/R999/menu"),
      { params: Promise.resolve({ restaurantId: "R999" }) }
    );
    expect(rMissingMenu.status).toBe(404);
  });

  it("treats empty numeric query params as omitted on restaurant search", async () => {
    mocks.searchRestaurants.mockResolvedValue({
      restaurants: [],
      pagination: { total: 0, limit: 10, offset: 0, hasMore: false },
    });

    const res = await restaurantsGET(
      new Request(
        "http://localhost/api/restaurants?city=Bengaluru&maxPriceBand=&minRating=&limit=&offset="
      )
    );
    expect(res.status).toBe(200);
    expect(mocks.searchRestaurants).toHaveBeenCalledWith(
      expect.objectContaining({
        city: "Bengaluru",
        maxPriceBand: undefined,
        minRating: undefined,
        limit: 10,
        offset: 0,
      })
    );
  });

  it("sanitizes unexpected errors to generic 500 responses", async () => {
    mocks.listOrders.mockRejectedValue(
      new Error('relation "secret_table" leaked')
    );

    const res = await listOrdersGET();
    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toEqual({
      success: false,
      error: "ORDER_HISTORY_FAILED",
    });
  });
});
