# Twiggy Genie — Architecture

Twiggy Genie is a diet-aware, allergen-conscious Indian food discovery and ordering platform built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Supabase (Auth + PostgreSQL + `SECURITY DEFINER` RPCs), server-side Gemini, and a stateless Streamable HTTP MCP server.

## High-Level Architecture

```mermaid
flowchart LR
  User["Browser (Desktop / Mobile)"]
  ExtMCP["External MCP Client / Inspector"]
  NextUI["Next.js App Router UI (src/app/page.tsx)"]
  RestAPI["REST API Routes (src/app/api/*)"]
  GenieAPI["POST /api/genie (Rate-limited SSE Agent)"]
  McpHTTP["POST /mcp (Stateless Streamable HTTP)"]
  CronAPI["GET/POST /api/internal/advance-orders (CRON_SECRET)"]
  Agent["Gemini Agent (src/lib/ai/gemini-agent.ts)"]
  McpServer["MCP Server (8 Tools, src/lib/mcp/server.ts)"]
  Domain["Domain Services (src/lib/domain/*)"]
  Sim["Order Lifecycle Simulator (order-simulator.service.ts)"]
  Safety["Safety & Guards (safety.service.ts, reference-guards.ts)"]
  Supabase["Supabase (Auth + Postgres + SECURITY DEFINER RPCs)"]
  Gemini["Gemini API (Server-only)"]

  User --> NextUI
  NextUI --> RestAPI
  NextUI --> GenieAPI
  ExtMCP --> McpHTTP
  GenieAPI --> Agent
  Agent --> Gemini
  Agent --> McpServer
  McpHTTP --> McpServer
  CronAPI --> Sim
  RestAPI --> Domain
  McpServer --> Domain
  Domain --> Safety
  Domain --> Sim
  Sim --> Supabase
  Domain --> Supabase
  McpHTTP --> Supabase
```

## Component Responsibilities

1. **Web Client (`src/app/`, `src/components/`)**
   - Single-shell authenticated workspace across Discover (`DiscoverView`), Menu (`MenuView`), Cart & Checkout Preview (`CartView`, `CheckoutPreviewView`), Orders (`OrdersView`, `ActiveOrderHero`, `DeliveryTracker`), Profile & Addresses, and the slide-over `GenieDrawer`.
   - Optimistic FIFO cart mutation queue (`src/lib/cart-optimistic.ts`) with rollback and authoritative reconciliation.
   - `ReplaceCartDialog` gates cross-restaurant replacement (`POST /api/cart/replace`).
   - `DeliveryTracker` and `ActiveOrderHero` recognize both `ACCEPTED` (emitted by `advance_order_status_atomic`) and legacy `CONFIRMED` statuses seamlessly.
   - Static verified imagery: `47/47` dish assets (`src/lib/dish-images.ts`) and `120/120` restaurant photos (`src/lib/restaurant-images.ts`).

2. **REST API (`src/app/api/`)**
   - Cookie-authenticated routes for `/api/auth/*`, `/api/profile`, `/api/profile/memory`, `/api/addresses`, `/api/cart`, `/api/cart/replace`, `/api/orders`, `/api/orders/preview`, `/api/orders/place`, `/api/orders/[orderId]/track`, `/api/orders/[orderId]/stream`, `/api/orders/[orderId]/cancel`, `/api/group-orders/*`, and `/api/genie`.
   - Dual-auth (cookie session **or** `Authorization: Bearer <token>`) approval endpoints: `POST /api/orders/approve` and `POST /api/orders/[orderId]/cancel/approve` (via `requireUserFromRequest`).
   - Public catalog endpoints: `/api/restaurants`, `/api/restaurants/[restaurantId]/menu`, `/api/suggestions/context`.
   - Rate-limited evaluation provisioning endpoint: `POST /api/eval/token` (accepts flat or `{ profile: ... }`, seeds a synthetic default address, returns `{ token }`).
   - `CRON_SECRET`-authenticated internal sweep endpoint: `GET/POST /api/internal/advance-orders` (fails closed with `503` if unset/weak, `401` if invalid).

3. **MCP Server & Transport (`src/lib/mcp/server.ts`, `src/app/mcp/route.ts`)**
   - Stateless Streamable HTTP (`sessionIdGenerator: undefined`, `enableJsonResponse: true`), excluded from `src/proxy.ts` cookie middleware.
   - Browser `Origin` validation on `POST`, `GET`, and `DELETE` (`403 UNTRUSTED_ORIGIN` for untrusted/malformed origins, no wildcard CORS; allows absent `Origin`, same-origin, loopback for MCP Inspector, and optional `MCP_ALLOWED_ORIGINS`).
   - Independent Bearer JWT verification via `getSupabaseAdmin().auth.getUser(token)` (`401` if invalid/missing; `405 Allow: POST` on authenticated `GET`/`DELETE`).
   - `view_cart` returns a valid empty-cart object (`itemCount: 0`, `subtotal: 0`, `items: []`) when no active cart row exists yet while preserving real DB/auth errors as `isError: true`.
   - Exact 8 typed tools with Zod input/output schemas (`src/lib/mcp/output-schemas.ts`):
     `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
   - `search_restaurants` wraps restaurant descriptions in `descriptionUntrusted: { content, trusted: false }`.

4. **AI Agent & Guardrails (`src/lib/ai/gemini-agent.ts`, `src/lib/ai/reference-guards.ts`)**
   - Connects to an in-memory `createMcpServer(userId)` instance bound to the authenticated user.
   - Injects saved safety profile (`diet`, `allergens`, `defaultBudget`) into `buildSystemInstruction` even when order history is empty.
   - Deterministically filters `get_menu` responses through `assertDishAllowed` both inside the MCP tool and inside `compactToolResultForModel` **before** menu rows reach Gemini.
   - Deterministic guards for ordinals, duplicate dish names, unavailable variants, generic pronouns, Hinglish hints, multi-turn cart edits, and `> ₹2,000` / budget confirmation messaging.
   - `APPROVAL_GATED_TOOLS` (`place_order`, `cancel_order`) pause execution inside the tool loop and emit approval cards; they can never self-approve or execute automatically.

5. **Order Lifecycle Simulator (`src/lib/domain/order-simulator.service.ts`)**
   - Advances active orders automatically through `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` (`30s` / `60s` / `90s` / `90s` configurable stage defaults).
   - `TERMINAL_ORDER_STATUSES` (`DELIVERED`, `CANCELLED`) and unknown statuses never advance.
   - **Concurrency safety:** Performs an optimistic compare-and-swap update (`UPDATE orders SET updated_at = claimTs WHERE id = ... AND status = ... AND updated_at = ...`) before calling `advance_order_status_atomic(p_order_id)`, guaranteeing at most one step per elapsed stage even under concurrent polls or scheduler runs.
   - Triggered automatically on `trackOrder`, `listOrders`, and `GET /api/orders/[orderId]/stream` (which polls every 5s), and optionally via `CRON_SECRET`-authenticated `/api/internal/advance-orders` or `advance_due_orders()` SQL (`FOR UPDATE SKIP LOCKED` + optional `pg_cron`).

6. **Domain Services (`src/lib/domain/`)**
   - `eta.service.ts`: Haversine distance travel time (25 km/h) + preparation minutes + 5-minute handoff buffer.
   - `order.service.ts`: enforces `restaurant.is_open` and delivery city compatibility (`DELIVERY_CITY_MISMATCH`) server-side in both `previewOrder` **and** `placeOrder`, verifies positive prices and live dish safety, and isolates user/order ownership.
   - `cart.service.ts`: routes `addToCart`, `replaceCart`, `updateCartItem`, and `removeFromCart` through atomic PostgreSQL RPCs sharing a per-user advisory lock (`pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0))`) so edits/removals expire unconsumed confirmations atomically; `updateCartItem` and `removeFromCart` fail closed if their RPCs are missing (no non-atomic downgrade).
   - `approval.service.ts`: verifies ownership, expiry, single-use, and live cart-item snapshot match before calling `approve_order_confirmation`.
   - `safety.service.ts`: enforces `veg`, `eggetarian`, `jain`, case-insensitive allergens, `> ₹2,000` hard confirmation gate, `default_budget` warning, and `markExternalContentAsUntrusted`.

## Data Model & Ownership

- **Catalog (public read):** `restaurants` (`120` rows), `dishes` (`3,000` rows).
- **User-owned (strictly scoped by `user_id` / `id = auth.uid()`):** `profiles`, `addresses`, `carts` (unique partial index: one active cart per user), `cart_items`, `order_confirmations` (10-min expiry, `approved_at`, `consumed_at`), `orders`, `order_items`, `order_events`, `order_cancellation_approvals` (5-min single-use).
- **Operational (`service_role` only, RLS enabled):** `genie_rate_limits`, `eval_token_rate_limits` (SHA-256 IP hash prefix), `group_orders`, `group_order_items`, `idempotency_keys`, `tool_audit_logs`.

## Confirmation-ID & Approval Security Model

```mermaid
sequenceDiagram
  participant Client as Web UI / External MCP Client
  participant Preview as preview_order
  participant Approve as POST /api/orders/approve
  participant Place as place_order
  participant DB as PostgreSQL RPC

  Client->>Preview: preview_order (optional addressId)
  Preview->>DB: Insert order_confirmations snapshot (approved_at = NULL, expires +10m)
  Preview-->>Client: confirmationId, total, etaMinutes, requiresConfirmation
  Client->>Approve: Explicit out-of-band approval (cookie or Bearer JWT)
  Approve->>DB: Verify owner, unexpired, unconsumed, live cart == snapshot
  Approve->>DB: approve_order_confirmation -> set approved_at
  Client->>Place: place_order(confirmationId)
  Place->>Place: Verify confirmation snapshot restaurant.is_open == true
  Place->>DB: place_order_atomic (locks row, checks approved_at/expiry/unused/safety/price)
  DB-->>Client: orderId (PLACED), confirmation consumed_at set, cart converted
```

Cancellation mirrors this pattern: `POST /api/orders/[orderId]/cancel/approve` issues a 5-minute single-use `approvalId`, and MCP `cancel_order` invokes `cancel_order_with_approval_atomic` (row-lock ordering: `orders` then `order_cancellation_approvals`).

## Migrations & RPCs (`supabase/migrations/`)

| Migration | Purpose |
| --- | --- |
| `20261222000000_baseline_schema.sql` | Reproducible idempotent baseline tables, RLS, `handle_new_user` trigger, and core RPCs (`approve_order_confirmation`, `place_order_atomic`, `cancel_order_atomic`, `advance_order_status_atomic`) |
| `20261223101500_replace_cart_atomic.sql` | `replace_cart_atomic` with advisory lock & safety checks |
| `20261224181500_cancel_order_approvals.sql` | `order_cancellation_approvals`, `approve_order_cancellation`, `cancel_order_with_approval_atomic` |
| `20261224181600_add_to_cart_atomic.sql` | `add_to_cart_atomic` (`MAX 50`, safety & single-restaurant checks) |
| `20261224200000_genie_rate_limits.sql` | `genie_rate_limits` & `consume_genie_rate_limit` |
| `20261225000000_cart_and_approval_hardening.sql` | `search_path` pinning, `price <= 0` rejection, confirmation expiry on mutation, lock ordering |
| `20261225120000_eggetarian_eval_ratelimit_and_groups.sql` | `eggetarian` diet, `eval_token_rate_limits` / `consume_eval_token_rate_limit`, `group_orders` / `group_order_items` |
| `20261226000000_order_lifecycle_and_closed_guard.sql` | Adds `'ACCEPTED'` to `approve_order_cancellation` allowlist + `advance_due_orders()` SQL (`FOR UPDATE SKIP LOCKED` + optional `pg_cron`) — **applied live** |
| `20261227000000_stale_confirmation_and_city_guard.sql` | Adds `update_cart_item_atomic` & `remove_from_cart_atomic`, enforces shared per-user advisory lock + canonical `cart_items` snapshot validation inside `approve_order_confirmation` & `place_order_atomic`, adds `DELIVERY_CITY_MISMATCH` and subtotal/total math checks in `place_order_atomic`, and expires sibling unconsumed confirmations |

## Trade-offs & Limitations

- **Stateless Streamable HTTP MCP** avoids sticky sessions on Vercel serverless at the cost of returning `405` on `GET`/`DELETE`.
- **Approval Trust Boundary:** `POST /api/orders/approve` and `POST /api/orders/[orderId]/cancel/approve` accept both cookie sessions and Bearer JWTs. This guarantees **authenticated consent** tied to the user's Supabase identity and server-side state, not cryptographic proof of physical human interaction (no WebAuthn/OTP/CAPTCHA).
- **Dual Enforcement (TS + Postgres RPCs)** duplicates safety rules intentionally to guarantee concurrency safety and defense in depth (including `is_open` and delivery-city checks inside `placeOrder` and `place_order_atomic`).
- **Simulator Scheduling:** On free-tier hosting without mandatory paid cron, orders advance automatically on every track/list/SSE read using CAS locking. Proactive advancement with zero active viewers requires enabling `CRON_SECRET` on `/api/internal/advance-orders` or enabling Supabase `pg_cron` with `advance_due_orders()`.
- **Real Concurrency Verification:** Forward-only migration `20261227000000` closes the SQL stale-confirmation race by design, but multi-session PostgreSQL race tests require a real Postgres instance (none available locally; mocked unit tests do not establish DB concurrency correctness).
