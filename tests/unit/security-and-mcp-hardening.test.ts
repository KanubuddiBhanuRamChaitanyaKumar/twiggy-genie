import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  getUser: vi.fn(),
  getRestaurantById: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => ({
    rpc: mocks.rpc,
    from: mocks.from,
    auth: { getUser: mocks.getUser },
  }),
}));
vi.mock("@/lib/domain/restaurant.service", () => ({
  getRestaurantById: mocks.getRestaurantById,
  searchRestaurants: vi.fn(),
}));

import {
  DELETE as mcpDELETE,
  GET as mcpGET,
  POST as mcpPOST,
} from "@/app/mcp/route";
import { createMcpServer } from "@/lib/mcp/server";
import { removeFromCart, updateCartItem } from "@/lib/domain/cart.service";
import { placeOrder } from "@/lib/domain/order.service";

const USER_ID = "00000000-0000-4000-8000-000000000111";
const CONF_ID = "00000000-0000-4000-8000-000000000222";
const ORDER_ID = "00000000-0000-4000-8000-000000000333";

describe("MCP Origin validation", () => {
  const originalAllowed = process.env.MCP_ALLOWED_ORIGINS;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.MCP_ALLOWED_ORIGINS;
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
  });

  afterEach(() => {
    if (originalAllowed === undefined) {
      delete process.env.MCP_ALLOWED_ORIGINS;
    } else {
      process.env.MCP_ALLOWED_ORIGINS = originalAllowed;
    }
  });

  it("rejects untrusted browser Origin with 403 and no wildcard CORS", async () => {
    const req = new NextRequest("https://twiggy-genie-six-gamma.vercel.app/mcp", {
      method: "POST",
      headers: {
        Origin: "https://evil.example",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
    });

    const res = await mcpPOST(req);
    expect(res.status).toBe(403);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    expect(await res.json()).toEqual({ error: "UNTRUSTED_ORIGIN" });

    const getRes = await mcpGET(
      new NextRequest("https://twiggy-genie-six-gamma.vercel.app/mcp", {
        method: "GET",
        headers: { Origin: "https://evil.example" },
      })
    );
    expect(getRes.status).toBe(403);

    const delRes = await mcpDELETE(
      new NextRequest("https://twiggy-genie-six-gamma.vercel.app/mcp", {
        method: "DELETE",
        headers: { Origin: "https://evil.example" },
      })
    );
    expect(delRes.status).toBe(403);
  });

  it("rejects malformed Origin header with 403", async () => {
    const res = await mcpPOST(
      new NextRequest("https://twiggy-genie-six-gamma.vercel.app/mcp", {
        method: "POST",
        headers: { Origin: "not-a-valid-url" },
        body: "{}",
      })
    );
    expect(res.status).toBe(403);
  });

  it("allows requests without Origin header and enforces Bearer auth (401)", async () => {
    const res = await mcpPOST(
      new NextRequest("https://twiggy-genie-six-gamma.vercel.app/mcp", {
        method: "POST",
        body: "{}",
      })
    );
    expect(res.status).toBe(401);
  });

  it("allows same-origin, loopback (MCP Inspector), and configured MCP_ALLOWED_ORIGINS", async () => {
    const same = await mcpPOST(
      new NextRequest("https://twiggy-genie-six-gamma.vercel.app/mcp", {
        method: "POST",
        headers: { Origin: "https://twiggy-genie-six-gamma.vercel.app" },
        body: "{}",
      })
    );
    expect(same.status).toBe(401); // Passed origin check, reached auth check.

    const local = await mcpPOST(
      new NextRequest("https://twiggy-genie-six-gamma.vercel.app/mcp", {
        method: "POST",
        headers: { Origin: "http://localhost:6274" },
        body: "{}",
      })
    );
    expect(local.status).toBe(401);

    process.env.MCP_ALLOWED_ORIGINS = "https://trusted-client.example";
    const allowed = await mcpPOST(
      new NextRequest("https://twiggy-genie-six-gamma.vercel.app/mcp", {
        method: "POST",
        headers: { Origin: "https://trusted-client.example" },
        body: "{}",
      })
    );
    expect(allowed.status).toBe(401);
  });
});

describe("MCP view_cart empty-cart behavior", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("returns empty cart snapshot when no active cart row exists yet", async () => {
    mocks.from.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            order: () => ({
              limit: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
              }),
            }),
          }),
        }),
      }),
    }));

    const server = createMcpServer(USER_ID);
    const client = new Client({ name: "qa-client", version: "1.0.0" });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(st), client.connect(ct)]);

    try {
      const res = (await client.callTool({ name: "view_cart", arguments: {} })) as {
        isError?: boolean;
        structuredContent?: Record<string, unknown>;
      };
      expect(Boolean(res.isError)).toBe(false);
      expect(res.structuredContent).toEqual({
        cartId: "",
        restaurantId: "",
        restaurantName: "",
        items: [],
        itemCount: 0,
        subtotal: 0,
      });
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });

  it("preserves database lookup errors as isError=true", async () => {
    mocks.from.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            order: () => ({
              limit: () => ({
                maybeSingle: async () => ({ data: null, error: { message: "db down" } }),
              }),
            }),
          }),
        }),
      }),
    }));

    const server = createMcpServer(USER_ID);
    const client = new Client({ name: "qa-client", version: "1.0.0" });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(st), client.connect(ct)]);

    try {
      const res = (await client.callTool({ name: "view_cart", arguments: {} })) as {
        isError?: boolean;
        content?: Array<{ text?: string }>;
      };
      expect(res.isError).toBe(true);
      expect(res.content?.[0]?.text).toMatch(/CART_LOOKUP_FAILED/);
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });
});

describe("Atomic cart edit/remove RPC wiring & placement city guard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("updateCartItem and removeFromCart call atomic RPCs and map domain errors without fallback", async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: {
        cartId: "cart-1",
        restaurantId: "R001",
        restaurantName: "Spice Garden",
        items: [],
        itemCount: 2,
        subtotal: 240,
      },
      error: null,
    });
    const updated = await updateCartItem(USER_ID, { dishId: "D0001", quantity: 2 });
    expect(updated.itemCount).toBe(2);
    expect(mocks.rpc).toHaveBeenCalledWith("update_cart_item_atomic", {
      p_user_id: USER_ID,
      p_dish_id: "D0001",
      p_quantity: 2,
    });

    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "P0001", message: "CART_ITEM_NOT_FOUND" },
    });
    await expect(removeFromCart(USER_ID, "D0001")).rejects.toThrow("CART_ITEM_NOT_FOUND");
    expect(mocks.rpc).toHaveBeenCalledWith("remove_from_cart_atomic", {
      p_user_id: USER_ID,
      p_dish_id: "D0001",
    });

    // Missing RPC (PGRST202 / 42883) must FAIL CLOSED — never fall back to non-atomic writes.
    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "PGRST202", message: "Could not find the function public.update_cart_item_atomic" },
    });
    await expect(updateCartItem(USER_ID, { dishId: "D0001", quantity: 2 })).rejects.toThrow(
      "CART_UPDATE_FAILED"
    );
    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "42883", message: "function public.remove_from_cart_atomic does not exist" },
    });
    await expect(removeFromCart(USER_ID, "D0001")).rejects.toThrow(
      "CART_REMOVE_FAILED"
    );
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("placeOrder rejects DELIVERY_CITY_MISMATCH before calling RPC and allows matching city", async () => {
    mocks.from.mockImplementation((table: string) => {
      if (table === "order_confirmations") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    snapshot: {
                      restaurant_id: "R001",
                      delivery_address: { city: "Delhi" },
                    },
                  },
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    mocks.getRestaurantById.mockResolvedValueOnce({
      id: "R001",
      city: "Bengaluru",
      is_open: true,
    });

    await expect(placeOrder(USER_ID, { confirmationId: CONF_ID })).rejects.toThrow(
      "DELIVERY_CITY_MISMATCH"
    );
    expect(mocks.rpc).not.toHaveBeenCalled();

    mocks.getRestaurantById.mockResolvedValueOnce({
      id: "R001",
      city: "delhi",
      is_open: true,
    });
    mocks.rpc.mockResolvedValueOnce({ data: ORDER_ID, error: null });

    const placed = await placeOrder(USER_ID, { confirmationId: CONF_ID });
    expect(placed).toEqual({ orderId: ORDER_ID, status: "PLACED" });
  });

  it("latest place_order_atomic migration uses checked_out (matching live carts_status_check)", () => {
    const sql = readFileSync(
      path.resolve(
        process.cwd(),
        "supabase/migrations/20261227010000_fix_place_order_cart_status.sql"
      ),
      "utf8"
    );
    expect(sql).toContain("SET status = 'checked_out'");
    expect(sql).not.toContain("SET status = 'converted'");
    expect(sql).toContain("pg_advisory_xact_lock");
    expect(sql).toContain("v_expected_sig");
    expect(sql).toContain("DELIVERY_CITY_MISMATCH");
  });
});
