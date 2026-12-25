# Twiggy Genie — Architecture

Twiggy Genie is a diet-aware, allergen-conscious Indian food discovery and ordering application built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Supabase (Auth + PostgreSQL + RPCs), Gemini (server-only agent), and a stateless Streamable HTTP MCP endpoint.

## High-Level Architecture

```mermaid
flowchart LR
  User["Browser (Desktop / Mobile)"]
  NextUI["Next.js App Router UI (src/app/page.tsx)"]
  RestAPI["REST API Routes (src/app/api/*)"]
  GenieAPI["POST /api/genie (Rate-limited Agent)"]
  McpHTTP["POST /mcp (Stateless Streamable HTTP)"]
  Agent["Gemini Agent (src/lib/ai/gemini-agent.ts)"]
  McpServer["MCP Server (8 Tools, src/lib/mcp/server.ts)"]
  Domain["Domain Services (src/lib/domain/*)"]
  Safety["Safety & Guards (safety.service.ts, reference-guards.ts)"]
  Supabase["Supabase (Auth + Postgres + SECURITY DEFINER RPCs)"]
  Gemini["Gemini API (Server-only)"]

  User --> NextUI
  NextUI --> RestAPI
  NextUI --> GenieAPI
  GenieAPI --> Agent
  Agent --> Gemini
  Agent --> McpServer
  McpHTTP --> McpServer
  RestAPI --> Domain
  McpServer --> Domain
  Domain --> Safety
  Domain --> Supabase
  McpHTTP --> Supabase
```

## Key Layers

1. **Web Client (`src/app/`, `src/components/`)**
   - Single-shell authenticated flow across Explore (`DiscoverView`), Menu (`MenuView`), Cart & Checkout Preview (`CartView`, `CheckoutPreviewView`), Orders (`OrdersView`), Profile & Addresses, and the slide-over `GenieDrawer`.
   - Optimistic FIFO cart queue (`src/lib/cart-optimistic.ts`) reconciles server responses and drops dependent edits when an atomic operation fails.
   - `ReplaceCartDialog` gates cross-restaurant replacement (`NO` preserves cart; `YES, CLEAR CART` calls `POST /api/cart/replace`).
   - `src/lib/dish-images.ts` maps base dish names to dedicated `public/images/dishes/*.jpg` assets; `src/lib/restaurant-images.ts` maps only verified restaurant IDs to `public/images/restaurants/RXXX.jpg` with tonal fallbacks for any unmapped ID.

2. **REST API (`src/app/api/`)**
   - Cookie-authenticated Supabase Auth routes for `/api/auth/*`, `/api/profile`, `/api/addresses`, `/api/cart`, `/api/cart/replace`, `/api/orders`, `/api/orders/preview`, `/api/orders/approve`, `/api/orders/place`, `/api/orders/[orderId]/track`, `/api/orders/[orderId]/cancel`, `/api/orders/[orderId]/cancel/approve`, and `/api/genie`.
   - Public read-only catalog endpoints: `/api/restaurants` (escaping LIKE wildcards and paginating diet filters past PostgREST's 1,000-row cap) and `/api/restaurants/[restaurantId]/menu`.
   - Input validation via Zod (`src/lib/validation/schemas.ts`), safe JSON parsing, UUID checks, explicit `401`/`400`/`404`/`503` mapping, and sanitized `500` error codes.

3. **MCP Server & External Endpoint (`src/lib/mcp/server.ts`, `src/app/mcp/route.ts`)**
   - Stateless Streamable HTTP (`sessionIdGenerator: undefined`, `enableJsonResponse: true`) requiring independent `Authorization: Bearer <supabase_access_token>` on `POST`, `GET`, and `DELETE`.
   - Returns `401` on missing/invalid tokens and `405` (`Allow: POST`) for authenticated `GET`/`DELETE`.
   - Registers 8 tools with structured Zod output schemas:
     `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
   - Marks external restaurant descriptions as untrusted (`descriptionUntrusted: { content, trusted: false }`).

4. **AI Agent & Guardrails (`src/lib/ai/`)**
   - Sanitizes client-supplied prompt context and separates untrusted user/UI strings from instructions.
   - Enforces deterministic reference guards (`reference-guards.ts`), reply-aligned dish ordering, `replace_cart` safety checks (fail closed on missing profile), and approval cards for `place_order`, `cancel_order`, and `replace_cart`.
   - Per-user rate limiting on `/api/genie` via `consume_genie_rate_limit` RPC.

5. **Database & Atomic RPCs (`supabase/migrations/`)**
   - `20261223101500_replace_cart_atomic.sql` — atomic cross-restaurant cart replacement.
   - `20261224181500_cancel_order_approvals.sql` — human-approval table & RPCs for MCP `cancel_order`.
   - `20261224181600_add_to_cart_atomic.sql` — serialized cart additions with `MAX 50` and safety checks.
   - `20261224200000_genie_rate_limits.sql` — persistent per-user rate limiting for `/api/genie`.
   - `20261225000000_cart_and_approval_hardening.sql` — pins `search_path = public, pg_temp`, rejects `price <= 0`, expires unconsumed confirmations on `add_to_cart_atomic`, allowlists cancellable statuses, and aligns lock ordering to prevent deadlocks.
   - `20261225120000_eggetarian_eval_ratelimit_and_groups.sql` — adds `'eggetarian'` to `profiles_diet_check` and cart RPCs (veg + egg allowed, meat/seafood rejected), creates `eval_token_rate_limits` + `consume_eval_token_rate_limit(text)` (SHA-256 IP hash prefix, RLS, `service_role` only), and creates `group_orders` + `group_order_items` (RLS, `service_role` only).

## Safety & Approval Invariants

- Diet (`veg`, `jain`, `eggetarian`), allergen (case-insensitive), and positive-price checks run in TypeScript domain services **and** PostgreSQL RPCs.
- Past-order preference memory (`preference-memory.service.ts`) is strictly isolated by `user_id` and re-validated against the user's **current** diet/allergen profile so history can never bypass safety rules.
- Group orders (`group-order.service.ts`) validate every participant item against that participant's own diet/allergens, flag `unresolvedRestrictions`, enforce single-restaurant and open-restaurant rules, and restrict final submission to the owner (`confirmSubmit: true`).
- Orders above ₹2,000 (or above a user's `default_budget`) always require explicit confirmation.
- Direct MCP `place_order` and `cancel_order` calls cannot self-approve; they require short-lived, single-use human approvals issued by cookie-authenticated web endpoints (`/api/orders/approve`, `/api/orders/[orderId]/cancel/approve`).
- All timestamps and ETA displays are normalized to `Asia/Kolkata` (IST).

## Core Data Model (Supabase PostgreSQL)

- **Catalog:** `restaurants` (`120` rows: `id`, `name`, `city`, `cuisine`, `description`, `rating`, `open_hours`, `is_open`, `price_band`, coords) and `dishes` (`3,000` rows: `id`, `restaurant_id`, `name`, `veg_type`, `jain_friendly`, `allergens[]`, `spice_level`, `prep_minutes`, `price`, `rating`).
- **User & Cart:** `profiles` (`id`, `diet`, `allergens[]`, `default_budget`, `preferred_city`), `addresses`, `carts` (one active cart per user via partial index/advisory lock), `cart_items`.
- **Checkout & Orders:** `order_confirmations` (10-min expiry, `approved_at`, `consumed_at`), `orders`, `order_events`, `order_cancellation_approvals` (5-min single-use approval, RLS enabled, `service_role` only).
- **Rate Limiting:** `genie_rate_limits` (`10/min`, `100/hr` UTC-aligned fixed windows) and `eval_token_rate_limits` (persistent IP-hash-prefix limiter for `/api/eval/token`), both RLS enabled and `service_role` only.
- **Group Orders & Streaming:** `group_orders`, `group_order_items` (share-code gated, RLS enabled, `service_role` only), plus stateless SSE routes `POST /api/genie` (streaming events) and `GET /api/orders/[orderId]/stream` (owner-scoped live status with 55s serverless reconnect cap).

## Authentication & Request Flows

- **Web App (`src/proxy.ts` + cookies):** Supabase SSR refreshes session cookies on page/API requests; protected routes call `requireUser()` and map unauthenticated requests to HTTP `401`.
- **MCP Endpoint (`/mcp`):** Excluded from `src/proxy.ts` cookie proxy matcher. Every `POST`, `GET`, and `DELETE` verifies `Authorization: Bearer <access_token>` independently via `getSupabaseAdmin().auth.getUser(token)`, creates a fresh per-request server/transport bound to `user.id`, and closes both in `finally`.
- **`POST /api/eval/token`:** Mints a fresh, isolated Supabase Auth evaluation user with the requested profile (`veg`, `jain`, `eggetarian`, `nonveg`), inserts its `profiles` row strictly (updating strictly the brand-new UUID if an `on_auth_user_created` trigger already created it with `23505`), and exchanges credentials via a stateless publishable client to return a real short-lived (~1 hour) Supabase Auth Bearer JWT compatible with `/mcp` (persistent DB-backed IP-hash rate limiting via `consume_eval_token_rate_limit`, `Cache-Control: no-store`, best-effort auth user cleanup on failure).

## Key Design Trade-offs

- **Stateless Streamable HTTP MCP** (`sessionIdGenerator: undefined`): eliminates shared session storage for Vercel serverless scaling at the cost of disabling SSE `GET` streams (`405 Allow: POST`).
- **Dual Enforcement (TS + Postgres RPCs):** slightly more code duplication, but guarantees atomic concurrency safety and prevents any bypass under parallel requests.
- **No Base-Schema Migration in Repo:** `supabase/migrations/` contains 6 incremental hardening/RPC/feature migrations; a brand-new Supabase project must have base tables and `place_order_atomic`/`cancel_order_atomic` provisioned before applying them.
- **Dedicated Static Dish & Restaurant Images (`47/47` + `120/120`):** zero external CDN dependency and exact cuisine accuracy, traded for ~`7.6 MB` of restaurant JPEGs in `public/images/restaurants/`.
