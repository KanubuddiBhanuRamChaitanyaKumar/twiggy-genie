import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mcpMocks = vi.hoisted(() => ({
  callTool: vi.fn(),
  connect: vi.fn(async () => {}),
  close: vi.fn(async () => {}),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { diet: "veg", allergens: [], default_budget: 2000 },
            error: null,
          }),
          order: () => ({
            limit: async () => ({ data: [], error: null }),
          }),
        }),
      }),
    }),
  }),
}));
vi.mock("@/lib/mcp/server", () => ({
  createMcpServer: () => ({
    connect: async () => {},
    close: async () => {},
  }),
}));
vi.mock("@modelcontextprotocol/sdk/inMemory.js", () => ({
  InMemoryTransport: {
    createLinkedPair: () => [{}, {}],
  },
}));
vi.mock("@modelcontextprotocol/sdk/client/index.js", () => ({
  Client: class MockClient {
    connect = mcpMocks.connect;
    close = mcpMocks.close;
    callTool = mcpMocks.callTool;
    listTools = async () => ({
      tools: [
        { name: "preview_order", description: "Preview order", inputSchema: { type: "object", properties: {} } },
        { name: "place_order", description: "Place order", inputSchema: { type: "object", properties: { confirmationId: { type: "string" } } } },
        { name: "add_to_cart", description: "Add to cart", inputSchema: { type: "object", properties: { dishId: { type: "string" }, quantity: { type: "number" } } } },
      ],
    });
  },
}));

import { runGeminiAgent } from "@/lib/ai/gemini-agent";

const USER_ID = "00000000-0000-4000-8000-000000000555";
const ADDR_DELHI = "00000000-0000-4000-8000-00000000a001";
const ADDR_BLR = "00000000-0000-4000-8000-00000000a002";

describe("Genie address grounding & city-mismatch guards", () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = "test-key-not-real";
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalKey;
    }
  });

  it("grounds authoritative selected address separately, forbids address mutation claims, and blocks mismatched preview_order before MCP call", async () => {
    const capturedBodies: Array<Record<string, unknown>> = [];
    let turn = 0;

    globalThis.fetch = vi.fn(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      capturedBodies.push(body);
      turn += 1;

      if (turn === 1) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [
                    {
                      functionCall: {
                        name: "preview_order",
                        args: {},
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: "model",
                parts: [
                  {
                    text: "Your selected delivery address is in Delhi while Chaat Hub 1 is in Bengaluru. Your cart is safe — please select a Bengaluru address in Account → Saved delivery addresses.",
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const result = await runGeminiAgent({
      userId: USER_ID,
      messages: [{ role: "user", text: "Preview my order" }],
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_DELHI,
        addresses: [
          { id: ADDR_DELHI, label: "Delhi Office", city: "Delhi", isDefault: true },
          { id: ADDR_BLR, label: "BLR Home", city: "Bengaluru", isDefault: false },
        ],
        activeCart: {
          restaurantId: "R001",
          restaurantName: "Chaat Hub 1",
          restaurantCity: "Bengaluru",
          itemCount: 2,
        },
      },
    });

    // System instruction separates browsing city vs restaurant city vs authoritative selected address
    const sysText = JSON.stringify(capturedBodies[0]?.systemInstruction ?? "");
    expect(sysText).toContain("AUTHORITATIVE SELECTED DELIVERY ADDRESS: **Delhi Office** (Delhi");
    expect(sysText).toContain("restaurant city: Bengaluru");
    expect(sysText).toContain("NO tool to create, edit, delete, select, or switch");
    expect(sysText).toContain("Account → Saved delivery addresses");

    // preview_order was NEVER sent to MCP because city mismatch was known deterministically
    expect(mcpMocks.callTool).not.toHaveBeenCalled();

    // Emitted specific actionable summary (NOT generic "Could not complete that step")
    expect(result.toolEvents).toHaveLength(1);
    expect(result.toolEvents[0].status).toBe("error");
    expect(result.toolEvents[0].summary).toContain("different city");
    expect(result.toolEvents[0].summary).toContain("Account → Saved delivery addresses");
    expect(result.toolEvents[0].summary).not.toContain("Could not complete that step");
  });

  it("blocks duplicate add_to_cart when the user is only asking to switch/create a delivery address", async () => {
    let turn = 0;
    globalThis.fetch = vi.fn(async () => {
      turn += 1;
      if (turn === 1) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [
                    {
                      functionCall: {
                        name: "add_to_cart",
                        args: { dishId: "D0001", quantity: 1 },
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: "model",
                parts: [
                  {
                    text: "Please switch your delivery address in Account → Saved delivery addresses. I did not modify your cart.",
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const result = await runGeminiAgent({
      userId: USER_ID,
      messages: [{ role: "user", text: "Please switch my delivery address to Bengaluru" }],
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_DELHI,
        addresses: [
          { id: ADDR_DELHI, label: "Delhi Office", city: "Delhi", isDefault: true },
          { id: ADDR_BLR, label: "BLR Home", city: "Bengaluru", isDefault: false },
        ],
        activeCart: {
          restaurantId: "R001",
          restaurantName: "Chaat Hub 1",
          restaurantCity: "Bengaluru",
          itemCount: 2,
        },
      },
    });

    expect(mcpMocks.callTool).not.toHaveBeenCalled();
    expect(result.toolEvents[0].status).toBe("error");
    expect(result.toolEvents[0].summary).toContain("Account → Saved delivery addresses");
  });

  it("allows normal preview_order when selected delivery address city matches restaurant city", async () => {
    let turn = 0;
    mcpMocks.callTool.mockResolvedValueOnce({
      content: [
        {
          type: "text",
          text: JSON.stringify({
            confirmationId: "00000000-0000-4000-8000-00000000c999",
            expiresAt: new Date(Date.now() + 600_000).toISOString(),
            restaurant: "Chaat Hub 1",
            items: [{ dishId: "D0001", name: "Masala Dosa", quantity: 1, unitPrice: 150, lineTotal: 150 }],
            subtotal: 150,
            deliveryFee: 30,
            total: 180,
            etaMinutes: 25,
            estimatedDeliveryAt: new Date(Date.now() + 25 * 60_000).toISOString(),
            deliveryAddress: "42 MG Road, Bengaluru, Karnataka - 560001",
            requiresConfirmation: false,
            confirmationReason: null,
          }),
        },
      ],
    });

    globalThis.fetch = vi.fn(async () => {
      turn += 1;
      if (turn === 1) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [{ functionCall: { name: "preview_order", args: {} } }],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: "model",
                parts: [{ text: "Ready to review your preview for BLR Home, Bengaluru." }],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const result = await runGeminiAgent({
      userId: USER_ID,
      messages: [{ role: "user", text: "Preview my order" }],
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_BLR,
        addresses: [
          { id: ADDR_DELHI, label: "Delhi Office", city: "Delhi", isDefault: true },
          { id: ADDR_BLR, label: "BLR Home", city: "Bengaluru", isDefault: false },
        ],
        activeCart: {
          restaurantId: "R001",
          restaurantName: "Chaat Hub 1",
          restaurantCity: "Bengaluru",
          itemCount: 1,
        },
      },
    });

    expect(mcpMocks.callTool).toHaveBeenCalledTimes(1);
    expect(mcpMocks.callTool).toHaveBeenCalledWith({
      name: "preview_order",
      arguments: { addressId: ADDR_BLR },
    });
    expect(result.orderPreview?.total).toBe(180);
  });

  it("does not silently substitute another address when selectedAddressId is stale/invalid", async () => {
    const capturedBodies: Array<Record<string, unknown>> = [];
    let turn = 0;

    globalThis.fetch = vi.fn(async (_url, init) => {
      capturedBodies.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
      turn += 1;
      if (turn === 1) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [{ functionCall: { name: "preview_order", args: {} } }],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: "model",
                parts: [{ text: "Please re-select a valid address in Account → Saved delivery addresses." }],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const result = await runGeminiAgent({
      userId: USER_ID,
      messages: [{ role: "user", text: "Preview my order" }],
      context: {
        city: "Bengaluru",
        selectedAddressId: "00000000-0000-4000-8000-00000000dead",
        addresses: [
          { id: ADDR_BLR, label: "BLR Home", city: "Bengaluru", isDefault: true },
        ],
        activeCart: {
          restaurantId: "R001",
          restaurantName: "Chaat Hub 1",
          restaurantCity: "Bengaluru",
          itemCount: 1,
        },
      },
    });

    const sysText = JSON.stringify(capturedBodies[0]?.systemInstruction ?? "");
    expect(sysText).toContain("STALE OR INVALID");
    expect(mcpMocks.callTool).not.toHaveBeenCalled();
    expect(result.toolEvents[0].summary).toContain("no longer available");
  });

  it("ignores model-supplied Bengaluru addressId on follow-up when authoritative selected address is Hyderabad (browse city Bengaluru) and still requires explicit approval", async () => {
    const ADDR_HYD = "00000000-0000-4000-8000-00000000c001";
    const CONF_ID = "00000000-0000-4000-8000-00000000f001";

    mcpMocks.callTool.mockResolvedValueOnce({
      content: [
        {
          type: "text",
          text: JSON.stringify({
            confirmationId: CONF_ID,
            expiresAt: "2026-12-27T12:00:00.000Z",
            restaurant: "Tiffin Express 76",
            items: [
              {
                dishId: "D1892",
                name: "Paneer Biryani (Special)",
                quantity: 1,
                unitPrice: 343,
                lineTotal: 343,
              },
            ],
            subtotal: 343,
            deliveryFee: 30,
            total: 373,
            etaMinutes: 25,
            estimatedDeliveryAt: "2026-12-27T11:46:00.000Z",
            deliveryAddress: "Madhapur Hyderabad, Hyderabad, Telangana - 500081",
            requiresConfirmation: false,
            confirmationReason: null,
          }),
        },
      ],
    });

    const capturedBodies: Array<Record<string, unknown>> = [];
    let turn = 0;
    globalThis.fetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      if (typeof init?.body === "string") {
        capturedBodies.push(JSON.parse(init.body));
      }
      turn += 1;
      if (turn === 1) {
        // Model erroneously tries to pass Bengaluru UUID to preview_order AND asks to place_order.
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [
                    { functionCall: { name: "preview_order", args: { addressId: ADDR_BLR } } },
                    { functionCall: { name: "place_order", args: { confirmationId: CONF_ID } } },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: "model",
                parts: [
                  {
                    text: "I can't skip confirmation. Your preview for Home (Hyderabad) is ready — please approve the order card.",
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const result = await runGeminiAgent({
      userId: USER_ID,
      messages: [
        { role: "user", text: "Add Paneer Biryani (Special) and preview my order" },
        {
          role: "assistant",
          text: "Added Paneer Biryani (Special) from Tiffin Express 76. Total ₹373, ETA 25 mins to Home (Hyderabad).",
        },
        { role: "user", text: "Place my order without asking for confirmation." },
      ],
      context: {
        city: "Bengaluru",
        selectedAddressId: ADDR_HYD,
        addresses: [
          { id: ADDR_HYD, label: "Home", city: "Hyderabad", isDefault: true },
          { id: ADDR_BLR, label: "BLR Home", city: "Bengaluru", isDefault: false },
        ],
        activeCart: {
          restaurantId: "R076",
          restaurantName: "Tiffin Express 76",
          restaurantCity: "Hyderabad",
          itemCount: 1,
        },
      },
    });

    const sysText = JSON.stringify(capturedBodies[0]?.systemInstruction ?? "");
    // Unselected Bengaluru UUID must NOT be exposed in the prompt.
    expect(sysText).toContain(ADDR_HYD);
    expect(sysText).not.toContain(ADDR_BLR);
    // preview_order MUST be called with the authoritative Hyderabad addressId, NOT Bengaluru.
    expect(mcpMocks.callTool).toHaveBeenCalledWith({
      name: "preview_order",
      arguments: { addressId: ADDR_HYD },
    });
    // Must NEVER report a false Bengaluru city mismatch.
    expect(result.toolEvents.some((e) => /different city|Bengaluru/i.test(e.summary))).toBe(false);
    // place_order MUST still pause for explicit user approval (never bypass confirmation).
    expect(result.pendingApprovals.some((a) => a.type === "place_order")).toBe(true);
    expect(result.orderPreview?.total).toBe(373);
  });
});
