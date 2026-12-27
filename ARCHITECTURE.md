# Twiggy Genie — Architecture

Twiggy Genie is a diet-aware, allergen-conscious Indian food discovery and ordering platform built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Supabase (Auth + PostgreSQL + `SECURITY DEFINER` RPCs), server-side Gemini, and a stateless Streamable HTTP MCP server.

**Final functional release commit:** `2c5e221a2986596f69e75b0e8b7ced02b0aea86e` (GitHub Actions CI `52127613639` — `completed/success`).

## High-Level Architecture

```mermaid
flowchart LR
  User["Browser (Desktop / Tablet / Mobile)"]
  ExtMCP["External MCP Client / Inspector"]
  NextUI["Next.js App Router UI (src/app/page.tsx)"]
  ResetUI["Reset Password UI (/reset-password)"]
  RestAPI["REST API Routes (src/app/api/*)"]
  GenieAPI["POST /api/genie (Rate-limited SSE Agent)"]
  McpHTTP["POST /mcp (Stateless Streamable HTTP)"]
  CronAPI["GET/POST /api/internal/advance-orders (CRON_SECRET)"]
  Agent["Gemini Agent (src/lib/ai/gemini-agent.ts)"]
  McpServer["MCP Server (8 Tools, src/lib/mcp/server.ts)"]
  Domain["Domain Services (src/lib/domain/*)"]
  Sim["Order Lifecycle Simulator (order-simulator.service.ts)"]
  Safety["Safety & Recovery Guards (safety.service.ts, recovery.ts)"]
  Supabase["Supabase (Auth + Postgres + 14 RPCs)"]
  Gemini["Gemini API (Server-only)"]

  User --> NextUI
  User --> ResetUI
  NextUI --> RestAPI
  NextUI --> GenieAPI
  ResetUI --> RestAPI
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
  RestAPI --> Safety
```

## Component Responsibilities

1. **Web Client (`src/app/`, `src/components/`)**
   - Single-shell authenticated workspace across Discover (`DiscoverView`), Menu (`MenuView`), Cart & Two-Step Checkout (`CartView`, `AddressSelectCard`, `CheckoutPreviewView`, `MobileCartSheet`), Orders (`OrdersView`, `ActiveOrderHero`, `OrderSummaryCards`, `DeliveryTracker`), Account (`AccountView`), `GenieDrawer`, and the responsive participant shared-link page (`src/app/group/[groupId]/page.tsx`, `GroupOrderPageClient`). Visible **`Start group order`** buttons on Menu and Cart open `GenieDrawer` with the active restaurant pre-selected (`GenieDrawerHandle`).
   - **Per-user saved address selection (`src/lib/address-selection.ts`):** Persists explicit selection in `localStorage` (`twiggy-genie:selected-address:${userId}`), separates **Selected** vs **Default**, validates ownership against fetched addresses, clears on logout, never silently falls back on stale explicit IDs, and immediately invalidates preview/confirmation when switched.
   - **Explicit two-step checkout:** `Cart → Review & verify order → Verify order → Ready to place order → Place order`. `Place order` is never rendered before verification succeeds and is hidden on expiry, error, or address change.
   - **Orders & safe reorder:** Active orders first, then past orders; compact cards with secondary copyable order IDs; Delivered/Cancelled states never show pending ETA; opening details auto-loads tracking with an in-flight guard (`trackingInFlightOrderIdRef`).
   - Optimistic FIFO cart mutation queue (`src/lib/cart-optimistic.ts`) with rollback, authoritative reconciliation, and `ReplaceCartDialog` gating cross-restaurant replacement (`POST /api/cart/replace`).
   - Immediate post-placement cart clear and UI transition occur only after authoritative `placeOrder` success, followed by non-blocking `loadOrders`.
   - Static imagery: `47/47` dish mappings (`src/lib/dish-images.ts`) and `120/120` cuisine-verified restaurant photos (`src/lib/restaurant-images.ts`).

2. **REST API (`src/app/api/`)**
   - Cookie-authenticated routes for `/api/auth/*`, `/api/profile`, `/api/profile/memory`, `/api/addresses`, `/api/cart`, `/api/cart/replace`, `/api/orders`, `/api/orders/preview`, `/api/orders/place`, `/api/orders/[orderId]/track`, `/api/orders/[orderId]/stream`, `/api/orders/[orderId]/cancel`, `/api/group-orders/*`, and `/api/genie`.
   - Dual-auth (cookie session **or** `Authorization: Bearer <token>`) approval endpoints: `POST /api/orders/approve` and `POST /api/orders/[orderId]/cancel/approve` (`requireUserFromRequest`).
   - Password-recovery endpoints: `POST /api/auth/forgot-password` (generic anti-enumeration response, trusted redirect URL via `NEXT_PUBLIC_SITE_URL` or verified request origin), `/auth/callback` (PKCE `exchangeCodeForSession`), and `GET/POST /api/auth/reset-password` (verifies fresh signed `amr` `recovery` claim bound to `user.id`).
   - Public catalog endpoints: `/api/restaurants` (supports optional `maxEtaMinutes` + `addressId` using fastest eligible dish), `/api/restaurants/[restaurantId]/menu`, `/api/suggestions/context` (IST time-of-day + Open-Meteo 5-minute per-city cache; enabled in production via `ENABLE_WEATHER_LOOKUP=true`, Bengaluru verified `weather.available=true`).
   - Rate-limited evaluation provisioning: `POST /api/eval/token` (flat or `{ profile }`, **optional/nullable `budget`**, seeds synthetic default address, `30/min` per IP hash & `120/hr` global via `20261227020000`).
   - `CRON_SECRET`-authenticated internal sweep: `GET/POST /api/internal/advance-orders` (fails closed with `503` if unset/weak, `401` if invalid).

3. **MCP Server & Transport (`src/lib/mcp/server.ts`, `src/app/mcp/route.ts`)**
   - Stateless Streamable HTTP (`sessionIdGenerator: undefined`, `enableJsonResponse: true`), excluded from `src/proxy.ts` cookie middleware.
   - Browser `Origin` validation on `POST`, `GET`, and `DELETE` (`403 UNTRUSTED_ORIGIN` on untrusted/malformed origins, no wildcard CORS; allows absent `Origin`, same-origin, loopback for MCP Inspector, and optional `MCP_ALLOWED_ORIGINS`).
   - Independent Bearer JWT verification via `getSupabaseAdmin().auth.getUser(token)` (`401` invalid/missing; `405 Allow: POST` on authenticated `GET`/`DELETE`).
   - `view_cart` catches only `ACTIVE_CART_NOT_FOUND` and returns a valid empty cart (`cartId: ""`, `items: []`, `itemCount: 0`, `subtotal: 0`), preserving DB/auth errors as `isError: true`.
   - Exact 8 typed tools with Zod input/output schemas (`src/lib/validation/schemas.ts`, `src/lib/mcp/output-schemas.ts`):
     `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.

4. **AI Agent & Guardrails (`src/lib/ai/gemini-agent.ts`, `src/lib/ai/reference-guards.ts`)**
   - Connects to an in-memory `createMcpServer(userId)` instance bound to the authenticated user.
   - Injects saved safety profile (`diet`, `allergens`, `defaultBudget`) and authoritative selected delivery address context into `buildSystemInstruction`.
   - Keeps **browsing city**, **preferred city**, **cart restaurant city**, and **selected delivery address city** distinct; avoids claiming unsupported address mutations; avoids duplicate `add_to_cart` calls on address-only turns; prevents `preview_order` when a known `DELIVERY_CITY_MISMATCH` exists; emits `Open Account → Saved delivery addresses` shortcut metadata.
   - Deterministically filters `get_menu` responses through `assertDishAllowed` both inside the MCP tool and inside `compactToolResultForModel` **before** menu rows reach Gemini, plus explicit pre-filtered refusal instruction.
   - `APPROVAL_GATED_TOOLS` (`place_order`, `cancel_order`) pause execution and emit approval cards; they cannot self-approve or auto-execute.

5. **Order Lifecycle Simulator (`src/lib/domain/order-simulator.service.ts`)**
   - Advances active orders through `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` (`30s` / `60s` / `90s` / `90s` configurable via `ORDER_STAGE_*_SECONDS`).
   - `TERMINAL_ORDER_STATUSES` (`DELIVERED`, `CANCELLED`) skip simulation immediately (zero extra simulator writes).
   - Accepts optional `knownOrder` to eliminate redundant `SELECT orders` round trips during `trackOrder` and `listOrders` while preserving ownership validation and CAS safety.
   - **Concurrency safety:** Optimistic compare-and-swap claim on `(id, status, updated_at)` before calling `advance_order_status_atomic(p_order_id)`, preventing duplicate stage jumps under concurrent polls.
   - Triggered on `trackOrder`, `listOrders`, and `GET /api/orders/[orderId]/stream` (5s polling). Optional autonomous sweep via `CRON_SECRET`-authenticated `/api/internal/advance-orders` or `advance_due_orders()` SQL (`FOR UPDATE SKIP LOCKED` + optional `pg_cron` — currently **not enabled** on free-tier DB).

6. **Domain Services (`src/lib/domain/`)**
   - `eta.service.ts`: Haversine distance travel time (25 km/h) + preparation minutes + 5-minute handoff buffer.
   - `order.service.ts`: enforces `restaurant.is_open` and `DELIVERY_CITY_MISMATCH` server-side in both `previewOrder` and `placeOrder`; parallelizes `order_events` and `order_items` in `trackOrder`; reuses `knownOrder` in `listOrders` and `trackOrder`.
   - `cart.service.ts`: routes `addToCart`, `replaceCart`, `updateCartItem`, and `removeFromCart` through atomic PostgreSQL RPCs sharing `pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0))`; `updateCartItem` and `removeFromCart` fail closed if their RPCs are missing (no non-atomic fallback).
   - `approval.service.ts`: parallelizes `carts` + `cart_items` reads, verifies ownership, expiry, single-use, and live cart-item snapshot match before calling `approve_order_confirmation`.
   - `safety.service.ts`: enforces `veg`, `eggetarian`, `jain`, case-insensitive allergens, `> ₹2,000` hard confirmation gate, `default_budget` warning, and `markExternalContentAsUntrusted`.

## Data Model & Ownership

- **Catalog (public read):** `restaurants` (`120` rows), `dishes` (`3,000` rows).
- **User-owned (scoped by `user_id` / `id = auth.uid()`):** `profiles`, `addresses`, `carts` (unique partial index: one active cart per user; `carts_status_check` allows `'active'`, `'checked_out'`, `'abandoned'`), `cart_items`, `order_confirmations` (10-min expiry, `approved_at`, `consumed_at`), `orders`, `order_items`, `order_events`, `order_cancellation_approvals` (5-min single-use).
- **Operational (`service_role` only, RLS enabled):** `genie_rate_limits`, `eval_token_rate_limits` (SHA-256 IP hash prefix), `group_orders`, `group_order_items`, `idempotency_keys`, `tool_audit_logs`.

## Checkout Confirmation & Password Recovery Flows

```mermaid
sequenceDiagram
  participant Client as Web UI / External MCP Client
  participant Preview as preview_order
  participant Approve as POST /api/orders/approve
  participant Place as place_order
  participant DB as PostgreSQL RPC

  Client->>Preview: preview_order (optional addressId)
  Preview->>DB: Check is_open, DELIVERY_CITY_MISMATCH, safety; insert order_confirmations (approved_at = NULL, +10m)
  Preview-->>Client: confirmationId, total, etaMinutes, requiresConfirmation
  Client->>Approve: Explicit approval (cookie or Bearer JWT)
  Approve->>DB: Parallel read carts + cart_items; verify owner, expiry, snapshot match
  Approve->>DB: approve_order_confirmation (advisory lock + canonical snapshot + expire siblings)
  Client->>Place: place_order(confirmationId)
  Place->>Place: Verify snapshot restaurant.is_open & city match
  Place->>DB: place_order_atomic (advisory lock, approved_at, expiry, unused, city, math, safety, cart='checked_out')
  DB-->>Client: orderId (PLACED), confirmation consumed_at set
```

```mermaid
sequenceDiagram
  participant User as Browser
  participant Forgot as POST /api/auth/forgot-password
  participant Supa as Supabase Auth (+ Brevo SMTP)
  participant CB as GET /auth/callback?next=/reset-password
  participant Reset as GET/POST /api/auth/reset-password

  User->>Forgot: Submit email
  Forgot->>Supa: resetPasswordForEmail(email, trustedRedirectTo)
  Forgot-->>User: Generic anti-enumeration message
  User->>CB: Open email link (PKCE code)
  CB->>Supa: exchangeCodeForSession(code)
  CB-->>User: Redirect to /reset-password
  User->>Reset: Check session & submit new password
  Reset->>Supa: auth.getUser()
  Reset->>Reset: hasFreshRecoveryAmr(accessToken, user.id, <=600s)
  Reset->>Supa: updateUser({ password }) (only if fresh recovery AMR)
```

Cancellation mirrors order confirmation: `POST /api/orders/[orderId]/cancel/approve` issues a 5-minute single-use `approvalId`, and MCP `cancel_order` invokes `cancel_order_with_approval_atomic` (row-lock ordering: `orders` then `order_cancellation_approvals`).

## Migrations & 14 Live RPCs (`supabase/migrations/`)

| Migration | Purpose | Live Status (`fzmzwizallptastezyvl`) |
| --- | --- | --- |
| `20261222000000_baseline_schema.sql` | Reproducible idempotent baseline tables, RLS, `handle_new_user` trigger, core RPCs *(retains draft `'converted'` cart status; superseded by `20261227010000`)* | Baseline |
| `20261223101500_replace_cart_atomic.sql` | `replace_cart_atomic` with advisory lock & safety checks | Applied |
| `20261224181500_cancel_order_approvals.sql` | `order_cancellation_approvals`, `approve_order_cancellation`, `cancel_order_with_approval_atomic` | Applied |
| `20261224181600_add_to_cart_atomic.sql` | `add_to_cart_atomic` (`MAX 50`, safety & single-restaurant checks) | Applied |
| `20261224200000_genie_rate_limits.sql` | `genie_rate_limits` & `consume_genie_rate_limit` | Applied |
| `20261225000000_cart_and_approval_hardening.sql` | `search_path` pinning, `price <= 0` rejection, confirmation expiry, lock ordering | Applied |
| `20261225120000_eggetarian_eval_ratelimit_and_groups.sql` | `eggetarian` diet, `eval_token_rate_limits`, `consume_eval_token_rate_limit`, `group_orders` / `group_order_items` | Applied |
| `20261226000000_order_lifecycle_and_closed_guard.sql` | Adds `'ACCEPTED'` to `approve_order_cancellation` + `advance_due_orders()` (`FOR UPDATE SKIP LOCKED`, optional `pg_cron`) | Applied |
| `20261227000000_stale_confirmation_and_city_guard.sql` | `update_cart_item_atomic`, `remove_from_cart_atomic`, canonical `cart_items` snapshot validation, `DELIVERY_CITY_MISMATCH` & math checks, expire sibling confirmations | Applied & verified |
| `20261227010000_fix_place_order_cart_status.sql` | Fixes `place_order_atomic` cart status `'converted'` → `'checked_out'` matching `carts_status_check` | Applied & verified (live order + replay test) |

| `20261227020000_eval_token_limits_and_cart_status_constraint.sql` | Raises `consume_eval_token_rate_limit` to `30/min per IP` & `120/hr global` and idempotently aligns `carts_status_check` to `('active', 'checked_out', 'abandoned')` | Applied & verified (`limits_30_120=true`, `legacy_converted_count=0`) |

**All 14 live RPCs:** `add_to_cart_atomic`, `advance_due_orders`, `advance_order_status_atomic`, `approve_order_cancellation`, `approve_order_confirmation`, `cancel_order_atomic`, `cancel_order_with_approval_atomic`, `consume_eval_token_rate_limit`, `consume_genie_rate_limit`, `place_order_atomic`, `remove_from_cart_atomic`, `replace_cart_atomic`, `rls_auto_enable`, `update_cart_item_atomic`.

- **Internal Genie-only cart helpers (NOT on `/mcp`):** `update_cart_item`, `remove_from_cart`, and `swap_cart_item` (`src/lib/domain/cart-edit.service.ts`) execute strictly inside `gemini-agent.ts` using existing atomic RPCs (`update_cart_item_atomic`, `remove_from_cart_atomic`, `add_to_cart_atomic`). `swap_cart_item` is a multi-step compensating swap (NOT a single cross-statement SQL transaction) with pre-mutation safety/max-50 checks, best-effort rollback, and `SwapCartPartialError` reconciliation. Public `/mcp` preserves **exactly 8 tools**.
- **Prompt-injection mitigation:** `compactToolResultForModel` omits `descriptionUntrusted` entirely so raw untrusted restaurant descriptions never enter Gemini's prompt context.
- **Deterministic Genie ETA & budget guards:** `src/lib/domain/eta-filter.ts` applies `calculateDeliveryEta` with authoritative address coordinates, and `gemini-agent.ts` enforces `ETA_LIMIT_EXCEEDED` / `ETA_UNVERIFIABLE`, delivery-fee-inclusive `BUDGET_LIMIT_EXCEEDED` (`subtotal + ₹30`), strict `strictTotalBudget` filtering inside `compactToolResultForModel("get_menu", ...)` / `dishMemory` (`7a3dde2`), and `enforceHighValueConfirmationReply()` (`> ₹2,000` additional confirmation notice — **no separate backend approval token** beyond `order_confirmations`). Public `GET /api/restaurants` & MCP `search_restaurants` also support optional `maxEtaMinutes` + `addressId` using each restaurant's **fastest eligible dish** matching diet/allergen rules (`8a0a5ab`, `e97c1d5`).
- **Applied forward-only migration `20261227020000`:** Applied and verified live on `fzmzwizallptastezyvl` (`carts_status_check`, `SECURITY DEFINER`, `search_path = public, pg_temp`, `service_role`-only grants, `limits_30_120 = true`, `legacy_converted_count = 0`).

## Trade-offs, Failure Handling & Honest Limitations

- **Stateless Streamable HTTP MCP** avoids sticky sessions on Vercel serverless at the cost of returning `405` on authenticated `GET`/`DELETE`.
- **Approval Trust Boundary:** Dual-auth (`cookie` or `Bearer JWT`) approval proves **authenticated consent** bound to Supabase identity and server-side state — not cryptographic proof of physical human presence (no WebAuthn/OTP/CAPTCHA).
- **Dual Enforcement (TS + Postgres RPCs):** Duplicates diet, allergen, `is_open`, `DELIVERY_CITY_MISMATCH`, and math checks across TypeScript and PostgreSQL for concurrency safety and defense in depth.
- **Fail-Closed Mutations:** `updateCartItem`, `removeFromCart`, `/api/internal/advance-orders`, and `cancel_order` fail closed when required RPCs, secrets, or approvals are missing.
- **Region & Latency:** Vercel serves requests routed through `bom1::iad1`; Supabase region was not independently queried in this docs sync. Structural RTT reductions (`1e2b711`) remove redundant DB reads without fabricating percentage speedups.
- **Simulator Scheduling:** Without `pg_cron` or `CRON_SECRET`, orders advance automatically on track/list/SSE reads rather than an autonomous background cron.
- **Real Concurrency Verification:** Multi-session PostgreSQL race tests require a live Postgres server (not available locally; mocked unit tests validate wiring/error handling only).
- **Password Recovery Email Delivery:** Brevo custom SMTP (`smtp-relay.brevo.com:587`) and redirect URLs are configured, but live inbox delivery and full end-to-end reset completion have not been manually verified.
