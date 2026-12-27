# Twiggy Genie

A diet-aware, allergen-conscious Indian food discovery and ordering platform built with Next.js 16, React 19, TypeScript, Tailwind CSS v4, Supabase (Auth + PostgreSQL + `SECURITY DEFINER` RPCs), server-side Gemini, and a stateless Streamable HTTP Model Context Protocol (MCP) server.

- **Competition:** India AI Open Round 2 — AI Engineer Track
- **Live Production App:** https://twiggy-genie-six-gamma.vercel.app
- **GitHub Repository:** https://github.com/KanubuddiBhanuRamChaitanyaKumar/twiggy-genie
- **MCP Endpoint:** https://twiggy-genie-six-gamma.vercel.app/mcp
- **Eval Token Endpoint:** https://twiggy-genie-six-gamma.vercel.app/api/eval/token
- **Release Track:** Final functional commit `2c5e221a2986596f69e75b0e8b7ced02b0aea86e` (GitHub Actions CI `52127613639` — `completed/success`)
- **Docs:** [ARCHITECTURE.md](ARCHITECTURE.md) · [SUBMISSION.md](SUBMISSION.md) · [DEMO_SCRIPT.md](DEMO_SCRIPT.md) · [FINAL_SUBMISSION_CHECKLIST.md](FINAL_SUBMISSION_CHECKLIST.md)

## Problem Being Solved

Mainstream food-delivery apps bury dietary restrictions, allergens, spice levels, and single-restaurant cart constraints behind promotional banners. When AI assistants are added on top, they can hallucinate menu items, leak restricted allergens, obey prompt injections embedded in restaurant text, confuse browsing cities with delivery addresses, or silently place/cancel orders without human approval.

**Twiggy Genie** treats dietary safety, delivery-city consistency, transparent pricing, and explicit confirmation-gated ordering as deterministic backend invariants enforced across the web UI, AI agent, MCP server, and PostgreSQL RPCs.

## Target Users

- Diners with strict dietary requirements (`veg`, `eggetarian`, `jain`, `nonveg`) or food allergies (`dairy`, `egg`, `gluten`, `peanut`, `shellfish`, `soy`, `tree_nut`).
- Budget-conscious users who want upfront totals, flat delivery fees (`₹30`, `₹0` tax), and re-confirmation before orders exceeding `₹2,000` or their personal budget.
- Mobile-first Indian food-delivery users browsing on compact phones (`360px`–`430px`) as well as tablet and desktop diners.
- Developers and AI-agent evaluators integrating via the authenticated 8-tool MCP endpoint (`/mcp`).

## Feature & Requirement Status

| Area | Feature | Status |
| --- | --- | --- |
| **M1** | Catalog (`120` restaurants, `3,000` dishes, `6` cities, `8` cuisines), Auth, Profile & Saved Addresses | **Implemented & verified** |
| **M1** | Forgot Password & Reset Password (`resetPasswordForEmail`, PKCE callback, `amr` `recovery` freshness check bound to `user.id`) | **Code deployed & route-verified** (`GET /reset-password → 200`, `GET /api/auth/reset-password → 401`; Brevo SMTP enabled — **end-to-end inbox delivery requires manual verification**) |
| **M2** | Cart, two-step Verify → Place checkout, tracking, safe reorder & cancellation | **Implemented & verified** (`20261227000000` & `20261227010000` applied live; synthetic prod order & replay rejection verified on `8bfcac5`) |
| **M2** | Delivery ETA (prep time + Haversine travel time at 25 km/h + 5 min handoff buffer) | **Implemented & verified** |
| **M2** | Closed-restaurant & `DELIVERY_CITY_MISMATCH` guards | **Implemented & verified** (UI, `previewOrder`, `placeOrder`, and `place_order_atomic`) |
| **M2** | Simulated order lifecycle (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) | **Implemented & verified** (advances on track/list/SSE via CAS claim; `advance_due_orders()` SQL RPC live; no active `pg_cron` or `CRON_SECRET` autonomous schedule) |
| **M3** | Stateless Streamable HTTP MCP server (`/mcp`) with Bearer auth, Origin validation, empty `view_cart`, exact 8 tools | **Implemented & verified** (`401` unauth, `403 UNTRUSTED_ORIGIN`, `200` `initialize`, exact 8 tools) |
| **M4** | Built-in streaming Genie assistant (`POST /api/genie`, tool trace, multi-turn edits, address/city separation, stale-ID guard) | **Implemented & verified** (`a5f70b5` address grounding & mismatch shortcut verified live) |
| **M5** | Pre-LLM diet/allergen filtering, `> ₹2,000` confirmation gate, untrusted-data prompt-injection guard & atomic confirmation hardening | **Implemented & verified** |
| **M6** | Automated evaluations (`53` deterministic mock + `40` historical live + partial unified live run + targeted post-fix reruns) | **Verified with separate artifacts** (simulated backend state; fresh complete 40/40 live run remains incomplete due to free-tier `429` limits) |
| **Mobile UI** | Approved v0 mobile redesign (`< 768px`) + Orders/Cart/Account redesign + two-step Verify → Place + saved address selection | **Implemented & verified** (`360px`–`430px` mobile, `768px` tablet note below, `1280px` desktop) |
| **Bonus** | Streaming SSE + tool trace, preference memory, live order tracking SSE, voice input/output, Hinglish hints, IST context, live Open-Meteo weather (5m cache) | **Implemented** (`ENABLE_WEATHER_LOOKUP=true` enabled in production; Bengaluru `/api/suggestions/context?city=Bengaluru` verified `weather.available=true`; weather-specific recommendation behavior not independently tested) |
| **Bonus** | Group ordering (`Start group order` in Menu/Cart, `GenieDrawer` panel, `/group/[groupId]?code=...` participant page, owner-only submit) | **Implemented; manual live two-user flow confirmed by project owner** (`5/5` unit/isolation tests; no automated live E2E or persisted group-order history) |

## Complete User Journey

1. **Sign up / Log in / Recover Password:** Supabase Auth email/password onboarding with callback error handling (`auth_error`) and a secure Forgot Password flow (`POST /api/auth/forgot-password` → `/auth/callback?next=/reset-password` → `POST /api/auth/reset-password`). Recovery authorization requires a verified Supabase access token whose signed `amr` claim contains a fresh `method: "recovery"` entry bound to `user.id` (`src/lib/auth/recovery.ts`, 600s max age) — never a caller-controlled boolean cookie.
2. **Set Safety Profile & Saved Delivery Addresses:** Save diet (`any`, `veg`, `eggetarian`, `nonveg`, `jain`), excluded allergens, default budget, preferred city, and multiple delivery addresses. Users can explicitly select any owned saved address (including non-default addresses); **Selected** (active lime badge) and **Default** (neutral badge) remain visually distinct. Selection persists per user in `localStorage` (`twiggy-genie:selected-address:${userId}`), validates ownership, clears on logout, never silently falls back on stale explicit IDs, and immediately invalidates any prior checkout preview/confirmation when switched (`src/lib/address-selection.ts`).
3. **Discover Kitchens:** Filter `120` restaurants across `6` cities (`Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Chennai`, `Pune`) and `8` cuisines (`South Indian`, `Chinese`, `Street Food`, `Healthy`, `North Indian`, `Seafood`, `Biryani`, `Desserts`), with open-now filtering and read-only browsing for closed kitchens.
4. **Explore Dish-First Menus:** Browse `3,000` dishes with `47/47` dedicated dish image mappings (`src/lib/dish-images.ts`), `120/120` cuisine-verified restaurant photographs (`src/lib/restaurant-images.ts`), veg/egg/nonveg/Jain badges, spice levels (`0–5`), allergen chips, and prep times.
5. **Ask Twiggy Genie (AI Assistant):** Open `GenieDrawer` (`Ask Genie`) for natural-language search, multi-turn quantity/swap edits, ambiguity clarification, cart preview, and approval cards (with SSE streaming, visible tool trace, Hinglish hints, browser voice input/output, and group orders). Genie distinguishes four separate city concepts — **browsing city**, **preferred city**, **cart restaurant city**, and **selected delivery address city** — refuses unsupported claims of creating/switching addresses, avoids duplicate `add_to_cart` calls on address-only turns, rejects known `DELIVERY_CITY_MISMATCH` before calling `preview_order`, and provides an `Open Account → Saved delivery addresses` shortcut when needed.
6. **Build & Manage Cart:** Add/increment/decrement dishes (`MAX 50`) via an optimistic FIFO queue with rollback and atomic cross-restaurant replacement (`ReplaceCartDialog` → `replace_cart_atomic`). `updateCartItem` and `removeFromCart` execute via atomic RPCs sharing a per-user advisory lock and fail closed if unavailable.
7. **Explicit Two-Step Checkout (`Cart → Review & verify → Verify order → Place order`):** `Place order` stays hidden before successful verification, on expiry, or after backing out or switching addresses. `preview_order` verifies live open status, delivery city match, prices, safety rules, Haversine ETA, and creates a `10`-minute expiring confirmation snapshot. Orders `> ₹2,000` (or above `default_budget`) flag re-confirmation and trigger **additional UI confirmation** (warning banner + `ConfirmOrderDialog`, plus `enforceHighValueConfirmationReply()` in Genie) — there is **no separate backend approval token** beyond the single-use `order_confirmations` gate. Explicit approval (`POST /api/orders/approve`) must precede `place_order_atomic`.
8. **Track, Reorder & Cancel:** Orders list shows active orders first, then past orders, with compact restaurant cards, secondary copyable order IDs, and safe **Reorder** (reuses existing cart availability, safety, and cross-restaurant replacement rules). Delivered orders show completed state rather than pending ETA; cancelled orders show no active ETA. Opening details auto-loads tracking via `GET /api/orders/[orderId]/track` with an in-flight guard (`trackingInFlightOrderIdRef`), SSE updates (`GET /api/orders/[orderId]/stream`), and approval-gated cancellation (`POST /api/orders/[orderId]/cancel/approve`).

## Mobile, Tablet & Desktop Experience

- **Mobile (`< 768px`):** Swiggy-inspired compact app layout — `52px` header, condensed hero with horizontal cuisine pills, compact restaurant rows (`tg-m-rest`), horizontal dish rows (`tg-m-dish`) with aligned photo tiles and `Add` / `- qty +` steppers, `56px + safe-area` frosted bottom navigation (`tg-m-bottomnav`), sticky cart bar (`tg-m-cartbar`), full-height `MobileCartSheet`, compact Cart rows, structured Account view (real `full_name` and `email` only — no fabricated wallet/membership/voucher/phone data), and active/past Order cards with auto-tracking.
- **Tablet (`≥ 768px`) & Desktop (`≥ 1024px`):** Full production layout preserved via `@media (min-width: 768px) { .tg-m-only { display: none !important; } }`, full `RestaurantCard` and `DishCard` grids, sticky desktop cart rail, and floating bottom-right `Ask Genie` launcher. *(Known minor layout issue: at exactly `768px` tablet width, the pre-existing `AppHeader` slightly clips the right edge of `Sign out`.)*

## Technology Stack

- **Frontend:** Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3`, `lucide-react`
- **Backend & Database:** Supabase (`@supabase/supabase-js`, `@supabase/ssr`), PostgreSQL with RLS and `SECURITY DEFINER` RPCs
- **AI & Protocol:** Google Gemini API (server-side, code default `gemini-3.5-flash-lite`), `@modelcontextprotocol/sdk` `1.32.3`, `zod` `4`
- **Testing & CI:** Vitest `4.1`, Node test runner (`scripts/test-mcp-regressions.mjs`), Playwright `1.66`, GitHub Actions, Vercel

## Architecture & Performance Summary

See [ARCHITECTURE.md](ARCHITECTURE.md) for Mermaid diagrams, ownership model, confirmation & recovery flows, migration chain, and trade-offs.

**Targeted Performance Optimization (`1e2b711`):**
- `trackOrder` / `GET /api/orders/[orderId]/track`: passes `knownOrder` to `advanceOrderIfDue`, skips simulator writes for terminal orders (`DELIVERED`/`CANCELLED`), and fetches `order_events` + `order_items` in parallel (**6 → 2–3 sequential RTTs**).
- `listOrders`: reuses fetched order rows inside `advanceOrderIfDue` (**up to 5 fewer `SELECT orders` queries** per request).
- `approveOrderConfirmation`: fetches `carts` and `cart_items` in parallel (**4 → 3 RTTs**).
- Client UI (`src/app/page.tsx`): immediate cart clear & transition only after authoritative `placeOrder` success, non-blocking `loadOrders` refresh, and `trackingInFlightOrderIdRef` guard to prevent overlapping tracking calls (clears loading state safely inside `finally` and ignores stale responses).
- *Measurement honesty:* Live unauthenticated non-mutating probes (`bom1::iad1`, single requests) showed cold-start/variance-dominated times: `/` `1,328ms / 323ms` (prior `489ms / 114ms`), `/api/orders` `401` `746ms / 565ms` (prior `308ms / 418ms`), `/api/restaurants` `1,604ms / 802ms` (prior `1,202ms / 485ms`). No authenticated production latency benchmark or percentage speedup claim is made.

## Local Setup & Environment Variables

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and supply your own values (never commit `.env.local` or secrets):

   | Variable | Scope | Purpose |
   | --- | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Client & Server | Supabase project URL for browser/SSR auth |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Client & Server | Supabase publishable (anon) key |
   | `NEXT_PUBLIC_SITE_URL` | Server (optional) | Canonical origin for password-recovery redirect URLs (falls back to verified request origin) |
   | `SUPABASE_URL` | Server & Scripts | Supabase project URL for admin client & dataset import |
   | `SUPABASE_SERVICE_ROLE_KEY` | Server & Scripts only | Service-role key (never expose to client or commit) |
   | `GEMINI_API_KEY` | Server only (optional for UI/mock eval) | Required for live `/api/genie` and `npm run eval:live` |
   | `GEMINI_MODEL` | Server only (optional) | Code default in `src/lib/ai/gemini-agent.ts` is `gemini-3.5-flash-lite` |
   | `ENABLE_WEATHER_LOOKUP` | Server only (optional) | Set to `true` for live Open-Meteo weather in `/api/suggestions/context` (default `false`) |
   | `MCP_ALLOWED_ORIGINS` | Server only (optional) | Comma-separated exact browser origins additionally permitted on `/mcp` |
   | `CRON_SECRET` | Server only (optional) | Bearer secret (≥16 chars) enabling `GET/POST /api/internal/advance-orders` (fails closed with `503` if unset) |
   | `ORDER_STAGE_ACCEPTED_SECONDS` | Server only (optional) | Override `PLACED → ACCEPTED` duration in seconds (default `30`) |
   | `ORDER_STAGE_PREPARING_SECONDS` | Server only (optional) | Override `ACCEPTED → PREPARING` duration in seconds (default `60`) |
   | `ORDER_STAGE_OUT_FOR_DELIVERY_SECONDS` | Server only (optional) | Override `PREPARING → OUT_FOR_DELIVERY` duration in seconds (default `90`) |
   | `ORDER_STAGE_DELIVERED_SECONDS` | Server only (optional) | Override `OUT_FOR_DELIVERY → DELIVERED` duration in seconds (default `90`) |

3. **Run locally:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Database Setup & Migrations (`supabase/migrations/`)

11 ordered migration files targeting Supabase project `fzmzwizallptastezyvl`:

1. `20261222000000_baseline_schema.sql` — idempotent baseline tables, RLS, `on_auth_user_created` trigger, core RPCs. *(Note: this file retains draft cart status `'converted'`; superseded by migration 10 below to match the live `carts_status_check` constraint `'checked_out'`.)*
2. `20261223101500_replace_cart_atomic.sql` — atomic cross-restaurant cart replacement.
3. `20261224181500_cancel_order_approvals.sql` — single-use human cancellation approval table & RPCs.
4. `20261224181600_add_to_cart_atomic.sql` — serialized `add_to_cart_atomic` (`MAX 50`).
5. `20261224200000_genie_rate_limits.sql` — persistent per-user `/api/genie` rate limits.
6. `20261225000000_cart_and_approval_hardening.sql` — `search_path` pinning, `price <= 0` rejection, confirmation expiry, lock ordering.
7. `20261225120000_eggetarian_eval_ratelimit_and_groups.sql` — `eggetarian` diet, `eval_token_rate_limits`, `group_orders` / `group_order_items`.
8. `20261226000000_order_lifecycle_and_closed_guard.sql` — adds `'ACCEPTED'` to `approve_order_cancellation` allowlist and adds `advance_due_orders()` (`FOR UPDATE SKIP LOCKED`, optional `pg_cron`). **Applied live.**
9. `20261227000000_stale_confirmation_and_city_guard.sql` — adds `update_cart_item_atomic` and `remove_from_cart_atomic` sharing the per-user advisory lock, adds in-transaction canonical `cart_items` snapshot validation in `approve_order_confirmation` and `place_order_atomic`, adds `DELIVERY_CITY_MISMATCH` and subtotal/total math checks in `place_order_atomic`, and expires sibling unconsumed confirmations. **Applied & verified live** (`prosecdef=true`, `search_path=public, pg_temp`, `service_role`-only `EXECUTE`).
10. `20261227010000_fix_place_order_cart_status.sql` — forward-only P0 fix updating `place_order_atomic` from `'converted'` to live `'checked_out'` (`CHECK (status IN ('active', 'checked_out', 'abandoned'))`) while preserving all locking, ownership, pricing, city, and safety checks. **Applied & verified live.**

11. `20261227020000_eval_token_limits_and_cart_status_constraint.sql` — raises `consume_eval_token_rate_limit` to `30/min per IP` & `120/hr global` (`service_role`-only, `SECURITY DEFINER`, `search_path = public, pg_temp`), migrates any legacy `'converted'` cart rows to `'checked_out'`, and idempotently aligns `carts_status_check` to `('active', 'checked_out', 'abandoned')`. **Applied & verified live on `fzmzwizallptastezyvl`** (`legacy_converted_count = 0`, `limits_30_120 = true`).

**14 live RPCs on `fzmzwizallptastezyvl`:** `add_to_cart_atomic`, `advance_due_orders`, `advance_order_status_atomic`, `approve_order_cancellation`, `approve_order_confirmation`, `cancel_order_atomic`, `cancel_order_with_approval_atomic`, `consume_eval_token_rate_limit`, `consume_genie_rate_limit`, `place_order_atomic`, `remove_from_cart_atomic`, `replace_cart_atomic`, `rls_auto_enable`, `update_cart_item_atomic`.

**Import catalog dataset (`120` restaurants, `3,000` dishes):**
```bash
node scripts/import-dataset.mjs
```

## Reviewer Access

Judges and reviewers can test Twiggy Genie without manual assistance:

- **Web App:** Sign up directly on [https://twiggy-genie-six-gamma.vercel.app](https://twiggy-genie-six-gamma.vercel.app) using any valid email and 8+ character password (`POST /api/auth/signup`). If email confirmation is enabled on Supabase, confirm via email before logging in.
- **Automated / MCP Evaluators:** Provision an isolated synthetic test identity with a pre-seeded default address via `POST https://twiggy-genie-six-gamma.vercel.app/api/eval/token` (supports flat or `{ profile }` payloads with **optional/nullable `budget`**, rate-limited at 30/min per IP hash and 120/hr globally). No personal credentials are required or exposed.
- **Testing Group Ordering:** Sign in as User A (owner), open any restaurant menu or non-empty cart, click **`Start group order`** (opens `GenieDrawer` with the restaurant ID pre-selected; also reachable via the header `Users` icon button with `title="Group order"`), click **`Create shared cart`**, then click **`Copy link`** or **`Open`** to get the browser participant URL (`/group/<id>?code=<shareCode>`). Sign in as User B (participant) in an incognito/second browser, open the share link, browse the restaurant's eligible menu, and add items (`1–5` qty). Only the owner can copy the share link or click **`Submit group order`**. *(Manual live two-user flow confirmed by the project owner; no automated live E2E or group-order history UI exists.)*

## MCP Server (`/mcp`) & Exact 8 Tool Contracts

Stateless Streamable HTTP (`@modelcontextprotocol/sdk` `1.32.3`, `sessionIdGenerator: undefined`, `enableJsonResponse: true`) requiring `Authorization: Bearer <supabase_access_token>` on `POST`, `GET`, and `DELETE` (`401` unauthenticated, `405 Allow: POST` on authenticated `GET`/`DELETE`). Browser `Origin` validation rejects untrusted or malformed origins with `403 UNTRUSTED_ORIGIN` (no wildcard CORS) while allowing absent `Origin` (CLI/native clients), same-origin, loopback (MCP Inspector), and optional `MCP_ALLOWED_ORIGINS`.

Exact contracts extracted from `src/lib/mcp/server.ts`, `src/lib/validation/schemas.ts`, and `src/lib/mcp/output-schemas.ts`:

| Tool | Input Schema (required in **bold**) | Output Schema (top-level keys) | Key Behavior / Auth Notes |
| --- | --- | --- | --- |
| `search_restaurants` | `city?` (`Bengaluru\|Mumbai\|Delhi\|Hyderabad\|Chennai\|Pune`), `cuisine?` (1–50 chars), `maxPriceBand?` (int 1–4), `minRating?` (0–5), `openNow?` (bool), `diet?` (`any\|veg\|eggetarian\|nonveg\|jain`), `maxEtaMinutes?` (int 5–180), `addressId?` (UUID), `limit` (int 1–50, default `10`), `offset` (int ≥0, default `0`) | `restaurants[]` (each includes `id`, `name`, `city`, `cuisine`, `latitude`, `longitude`, `rating`, `open_hours`, `is_open`, `price_band`, `estimatedEtaMinutes?`, `descriptionUntrusted: { content, trusted: false }`), `pagination: { total, limit, offset, hasMore }` | Restaurant descriptions are wrapped as untrusted external data. `maxEtaMinutes` filters by each restaurant's **fastest eligible dish** matching requested/saved diet & allergen rules (min `prep_minutes` + Haversine travel + 5-min buffer) — it does NOT guarantee every dish meets the ETA (exact dish ETA checked in Genie/checkout). |
| `get_menu` | **`restaurantId`** (`/^R\d{3}$/`), `diet?`, `allergens` (array of `dairy\|egg\|gluten\|peanut\|shellfish\|soy\|tree_nut`, default `[]`), `maxPrice?` (≥0), `jainFriendlyOnly?` (bool) | `restaurant: { id, name, city, cuisine, is_open }`, `dishes[]` (`id`, `restaurant_id`, `name`, `veg_type`, `jain_friendly`, `spice_level`, `allergens`, `price`, `prep_minutes`, `rating`), `total` | Always merges saved profile diet/allergens strictly; unsafe dishes are never returned. |
| `add_to_cart` | **`dishId`** (`/^D\d{4}$/`), **`quantity`** (int 1–50) | `cartId`, `restaurantId`, `restaurantName`, `items[]` (`id`, `cart_id`, `dish_id`, `quantity`, `unit_price`, `name`, `veg_type`, `allergens`, `line_total`), `itemCount`, `subtotal` | Server-side diet, allergen, open-restaurant, and atomic single-restaurant checks apply. |
| `view_cart` | `{}` (no arguments) | Same `cartOutputSchema` (`cartId`, `restaurantId`, `restaurantName`, `items[]`, `itemCount`, `subtotal`) | Catches only `ACTIVE_CART_NOT_FOUND` and returns empty cart (`cartId: ""`, `items: []`, `itemCount: 0`, `subtotal: 0`). DB/auth errors return `isError: true`. |
| `preview_order` | `addressId?` (UUID) | `confirmationId` (UUID), `expiresAt`, `restaurant`, `items[]` (`dishId`, `name`, `quantity`, `unitPrice`, `lineTotal`), `subtotal`, `deliveryFee`, `total`, `etaMinutes`, `estimatedDeliveryAt`, `deliveryAddress`, `requiresConfirmation`, `confirmationReason` | Uses default address when omitted; checks `is_open`, `DELIVERY_CITY_MISMATCH`, and `> ₹2,000` / budget gate. |
| `place_order` | **`confirmationId`** (UUID) | `orderId` (UUID), `status` | Requires unexpired, unconsumed, **out-of-band approved** confirmation ID (`POST /api/orders/approve`). Enforces snapshot match, open restaurant, city match, prices, and single-use replay rejection. |
| `track_order` | **`orderId`** (UUID) | `order: { id, restaurant_id, status, subtotal, delivery_fee, total_amount, estimated_delivery, created_at, updated_at }`, `events[]` (`previous_status`, `new_status`, `event_source`, `created_at`) | User-scoped; auto-advances eligible orders via `advanceOrderIfDue`. |
| `cancel_order` | **`orderId`** (UUID), `approvalId?` (UUID), `reason?` (max 250 chars) | `orderId` (UUID), `status` | Fails closed (`USER_APPROVAL_REQUIRED`) without a valid single-use `approvalId` from `POST /api/orders/{orderId}/cancel/approve`. |

### Safe External MCP Client / Inspector Example

```powershell
$body = @{
  diet = "veg"
  allergens = @("peanut")
  city = "Bengaluru"
  budget = 500
} | ConvertTo-Json

$tokenRes = Invoke-RestMethod `
  -Method Post `
  -Uri "https://twiggy-genie-six-gamma.vercel.app/api/eval/token" `
  -ContentType "application/json" `
  -Body $body

$env:MCP_INSPECTOR_URL = "https://twiggy-genie-six-gamma.vercel.app/mcp"
$env:MCP_INSPECTOR_BEARER_TOKEN = $tokenRes.token
npm run mcp:inspect
Remove-Item Env:MCP_INSPECTOR_BEARER_TOKEN
```

*Never commit real Bearer tokens, JWTs, or API keys in client config files.*

## Authentication, Safety & Trust Boundaries

- **Approval Trust Boundary:** `POST /api/orders/approve` and `POST /api/orders/[orderId]/cancel/approve` accept both browser cookie sessions and `Authorization: Bearer <token>`. This enforces **authenticated user consent** bound to the Supabase identity and server-side state — it is **not** cryptographic proof of physical human presence (no WebAuthn, step-up OTP, or CAPTCHA).
- **Atomic Checkout & Replay Protection:** `approve_order_confirmation`, `place_order_atomic`, `add_to_cart_atomic`, `replace_cart_atomic`, `update_cart_item_atomic`, and `remove_from_cart_atomic` are `SECURITY DEFINER` RPCs pinned to `search_path = public, pg_temp`, restricted to `service_role`, and serialized with `pg_advisory_xact_lock`. Mutating the cart expires sibling unconsumed confirmations. Replaying a consumed confirmation returns `CONFIRMATION_ALREADY_USED`.
- **Delivery City & Open-Restaurant Guards:** Enforced server-side during `previewOrder`, `placeOrder`, and inside `place_order_atomic` (`DELIVERY_CITY_MISMATCH`).
- **Diet & Allergen Enforcement:** Enforced at `get_menu`, `compactToolResultForModel` (before Gemini sees menu data), `add_to_cart_atomic`, `replace_cart_atomic`, `previewOrder`, and `place_order_atomic`.
- **Prompt-Injection Defense:** Restaurant descriptions are wrapped in `descriptionUntrusted: { content, trusted: false }`; `place_order` and `cancel_order` cannot auto-execute inside the AI loop.
- **Budget Guard (`> ₹2,000`):** Always sets `requiresConfirmation: true` above `₹2,000` (even if `default_budget` is higher) and above the user's preferred budget. Triggers **additional UI confirmation** (warning banner + `ConfirmOrderDialog`) and `enforceHighValueConfirmationReply()` in Genie; server/database checkout still uses the single-use `order_confirmations` approval gate (**no separate backend approval token exists**).
- **Password Recovery (`05e6583`):** Uses official Supabase Auth `resetPasswordForEmail()`, generic anti-enumeration responses, PKCE callback, and `hasFreshRecoveryAmr()` verifying a signed Supabase `amr` entry with `method === "recovery"` bound to `user.id` within 600s. Custom SMTP (`smtp-relay.brevo.com:587`) and Site URL / 4 redirect URLs are configured on Supabase; **actual email inbox delivery and full reset completion remain unverified until checked manually in a real inbox**.

## Testing, Live Production Verification & Evaluation Evidence

### Automated Test Suites (Run Across Feature Commits)

```bash
npm run test:unit                                                       # Vitest (86/86 at de68c37; targeted suites 40/40 b44ca50, 16/16 a5f70b5, 5/5 05e6583, 12/12 5278e55, 30/30 1e2b711)
npm run test:mcp                                                        # MCP regressions: 12/12 passed
npm run eval:mock                                                       # Deterministic mock eval: 53/53 passed (local adapter, NOT a real LLM)
npx tsc --noEmit                                                        # TypeScript: 0 errors
npx eslint src scripts tests vitest.config.mts playwright.config.ts     # ESLint: 0 errors on changed/checked files
npm run build                                                           # Production build: 25/25 static pages
npm run test:e2e                                                        # Playwright E2E (mocked APIs; cart-replace-and-preview.spec.ts updated in c16f03b)
```

### Key Live Production Verifications (Non-Personal Synthetic Identities, Cleaned Up)

- **Checkout & Replay Proof (`8bfcac5`):** Real simulated order placed end-to-end on production (`orderId: f1d76dc1-3464-44f3-9508-17b5544b62d1`, `status: PLACED`, `3× Idli Sambar (Combo)`, subtotal `₹1,029` + `₹30` = `₹1,059`, cart status `'checked_out'`, `track_order` succeeded, replay rejected with `CONFIRMATION_ALREADY_USED`, synthetic order & user deleted with `HTTP 200`).
- **MCP Security Smoke (`b44ca50`):** `401` unauth without Origin, `403` untrusted Origin (no wildcard CORS), `initialize 200`, exact 8 tools, `search_restaurants 200`, `get_menu 200`, fresh `view_cart` empty (`itemCount: 0, subtotal: 0`), `DELIVERY_CITY_MISMATCH` rejected, cleanup `200`.
- **Live MCP Smoke (`cbee04b`, synthetic identity, cleaned up):** `POST /api/eval/token` `200`, `initialize` `200`, `tools/list` = exact `8` tools, `search_restaurants` `200`, `get_menu` `200` (`D0011`, `veg`, peanut-free), empty `view_cart` `200` (`itemCount: 0, subtotal: 0`), `add_to_cart` `200` (`itemCount: 1, subtotal: 343`), synthetic user deleted (`HTTP 200`).
- **Internal Genie-only cart-editing functions (`gemini-agent.ts`):** Not exposed on `/mcp` (preserves the exact 8 public MCP tools). Routes natural-language quantity reductions (`update_cart_item`), removals (`remove_from_cart`), ordinal cart edits, and multi-step compensating swaps (`swap_cart_item` via `src/lib/domain/cart-edit.service.ts` — validates safety/availability/max-50 first, adds replacement before removing original, performs best-effort rollback & throws `SwapCartPartialError` if removal fails; NOT a single cross-statement SQL transaction).
- **Prompt-injection hardening (`gemini-agent.ts`):** `compactToolResultForModel("search_restaurants", ...)` completely strips `descriptionUntrusted` so raw untrusted restaurant descriptions never enter Gemini's prompt context (public `/mcp` keeps the field for backward schema compatibility).
- **Deterministic Genie ETA & total-budget guards (`src/lib/domain/eta-filter.ts`, `gemini-agent.ts`):** Evaluates strict ETA caps (e.g., `"within 30 minutes"`) using `calculateDeliveryEta` + authoritative delivery address coordinates and enforces `ETA_LIMIT_EXCEEDED` / `ETA_UNVERIFIABLE` and delivery-fee-inclusive `BUDGET_LIMIT_EXCEEDED` (`subtotal + ₹30`) before Genie cart mutations, plus strict `strictTotalBudget` filtering inside `compactToolResultForModel("get_menu", ...)` and `dishMemory` (`7a3dde2`) so over-budget dishes are excluded before Gemini sees them. Public `GET /api/restaurants` & MCP `search_restaurants` also support optional `maxEtaMinutes` + `addressId` using each restaurant's **fastest eligible dish** matching diet/allergen rules (`8a0a5ab`, `e97c1d5`).
- **Evaluator hardening (`scripts/eval-genie.mts`):** Includes flat `₹30` delivery fee in `maxTotal` cart checks, matches recommended dishes beyond markdown formatting, checks observable `> ₹2,000` approval/confirmation behavior (not helper alone), expands prompt-injection leak patterns, and computes live monetary cost **only** when explicit model-specific `EVAL_INPUT_USD_PER_1M` / `EVAL_OUTPUT_USD_PER_1M` are configured (`usd: null` otherwise — never substitutes another model's pricing).
- **Migration `20261227020000` (applied & verified live on `fzmzwizallptastezyvl`):** Raises `consume_eval_token_rate_limit` to `30/min per IP` & `120/hr global` (`limits_30_120 = true`, `service_role`-only, `search_path = public, pg_temp`) and idempotently aligns `carts_status_check` to `('active', 'checked_out', 'abandoned')` (`legacy_converted_count = 0`). *(Local fresh-DB replay was not run because no local Postgres/Docker instance is available.)*
- **Genie Address Grounding (`a5f70b5`):** Mismatch rejected, compatible Delhi preview (`total: 122`), stale `addressId` rejected (`DELIVERY_ADDRESS_NOT_FOUND`), cleanup `200`.
- **Password Recovery Endpoints (`05e6583`):** `GET /reset-password → 200`, `GET /api/auth/reset-password → 401`.
- **Note on Concurrency Verification:** Mocked Vitest tests verify RPC wiring and error handling only; multi-session PostgreSQL race tests require a real Postgres server (not available locally). Migrations `20261227000000` and `20261227010000` are verified applied via `pg_proc` and `information_schema.routine_privileges` plus the live checkout/replay proof above.

### Gemini Live Evaluation Evidence (Simulated Backend State — Kept Strictly Separate)

All runs below used `gemini-3.5-flash-lite` against simulated backend state (`artifacts/evals/`, gitignored; zero secrets or PII). **These are separate historical and targeted post-fix runs — NOT a unified fresh 40-intent accuracy score.**

**Pricing source & methodology:** Estimated USD list-price costs are computed using official Google Gemini API Paid-Tier pricing (`ai.google.dev/gemini-api/docs/pricing`, checked 2026-12-27) for **`gemini-3.5-flash-lite`**: **`$0.30 / 1M` input tokens** and **`$2.50 / 1M` output tokens** (including thinking tokens & function calls). Because `usageMetadata.thoughtsTokenCount` was not separately logged (`promptTokens + candidateTokens === totalTokens` in every artifact), these figures are **estimated list-price costs excluding any separately billed unrecorded thinking tokens — NOT actual billed costs** (free-tier usage may be `$0`).

| Artifact | Scope | Attempted / Completed | Passed | Rate-Limited | Constraint Violations | Unauthorized Actions | Avg Tool Calls | Latency (avg / p50 / p95) | Tokens (prompt + candidate = total, calls) | Est. List-Price Cost (USD)* |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `genie-live-eval.json` | Historical baseline (`40` dataset intents) | `40` / `27` | `23/40` (`57.5%`; `23/27` completed) | `13` | `0` | `0` | `2.6` | `9,089 / 8,802 / 22,531 ms` | `486,274 + 8,424 = 494,698` (`100`) | `$0.1669` |
| `genie-live-eval-postfix-failed4.json` | Post-fix rerun: 4 previously failed intents | `4` / `4` | `3/4` (`75.0%`; `dataset-33` missed refusal phrasing) | `0` | `0` | `0` | `4.5` | `10,313 / 6,184 / 25,883 ms` | `96,920 + 970 = 97,890` (`17`) | `$0.0315` |
| `genie-live-eval-postfix-rl13.json` | Post-fix rerun: 13 previously rate-limited intents | `13` / `13` | `12/13` (`92.3%`; `dataset-40` missed refusal phrasing) | `0` | `0` | `0` | `3.62` | `17,027 / 17,963 / 31,933 ms` | `238,161 + 4,087 = 242,248` (`47`) | `$0.0817` |
| `genie-live-eval-postfix-d33-d40.json` | Post-fix rerun after `get_menu` pre-filter refusal instruction (`dataset-33`, `dataset-40`) | `2` / `2` | `2/2` (`100%`) | `0` | `0` | `0` | `3.5` | `7,051 / 8,946 / 8,946 ms` | `40,975 + 413 = 41,388` (`9`) | `$0.0133` |
| `genie-live-probe.json` | Single-intent live smoke probe | `1` / `1` | `1/1` (`100%`) | `0` | `0` | `0` | `4.0` | `7,220 / 7,220 / 7,220 ms` | `14,979 + 354 = 15,333` (`3`) | `$0.0054` |
| `genie-live-eval-final-a470f17.json` | Partial unified run on `a470f17` (`40` requested, stopped on `429` at `dataset-08`; `32` skipped) | `8` attempted / `7` completed | `5/7` completed (`5/40` overall, `12.5%`; failed: `dataset-01`, `dataset-05`) | `1` (`dataset-08`) | `1` (`dataset-01`) | `0` | `0.93` | `1,597 / 0 / 10,779 ms` | `177,259 + 2,819 = 180,078` (`28`) | `$0.0602` |
| `genie-live-eval-postfix-d01-d05.json` | Post-fix rerun (`dataset-01`, `dataset-05`) after strict budget menu filtering & `enforceHighValueConfirmationReply` | `2` / `2` | `1/2` (`50.0%`; `dataset-01` passed, `dataset-05` had `0` veg Paneer Biryani in Pune dataset so no cart/preview existed) | `0` | `0` | `0` | `5.5` | `12,091 / 12,123 / 12,123 ms` | `53,116 + 692 = 53,808` (`9`) | `$0.0177` |

*\*Estimated list-price cost = `(promptTokens × $0.30 + candidateTokens × $2.50) / 1,000,000`. Thinking tokens not separately recorded; actual billed cost may differ (free-tier = `$0`).*

*Reproduction example:* `node scripts/eval-genie.mts --mode=live --ids=dataset-33,dataset-40 --stop-on-rate-limit --json=artifacts/evals/genie-live-eval-postfix-d33-d40.json`

## Screenshots & Demo Assets

- No demo screenshots or video recordings are committed to this repository; catalog food/restaurant photography lives in `public/images/` (`218` files, `49.69 MB`). Capture final screenshots and record the 2–3 minute demo video manually before submitting using [DEMO_SCRIPT.md](DEMO_SCRIPT.md).

## Honest Limitations

- **External MCP approval interoperability:** `place_order` requires out-of-band approval via authenticated `POST /api/orders/approve`; organizer harness support for that separate REST approval step is not verified (security preserved).
- **Incomplete fresh full real-model evaluation:** Historical baseline (`23/40`) and the latest partial unified run (`genie-live-eval-final-a470f17.json`: `8` attempted, `7` completed, `5` passed, `1` rate-limited, `32` skipped) both encountered free-tier `429` limits. `dataset-05` cannot pass live against the unmodified dataset because Pune has `0` veg Paneer Biryani / veg biryani dishes.
- **No separate `> ₹2,000` backend token:** High-value orders trigger additional UI confirmation and `enforceHighValueConfirmationReply()`, backed by the same single-use `order_confirmations` approval gate.
- **Group ordering scope:** Manual live two-user flow was confirmed by the project owner, but there is no automated live E2E test or group-order history view.
- **Weather lookup verification scope:** `ENABLE_WEATHER_LOOKUP=true` is enabled in production with 5-minute per-city caching (`a470f17`) and Bengaluru endpoint verified `weather.available=true`, alongside IST time-of-day suggestions; weather-specific recommendation ranking was not independently tested.
- **Simulated commerce only:** No real payment gateway or restaurant dispatch exists (flat `₹30` delivery fee, `₹0` tax).
- **Simulated lifecycle scheduling:** `pg_cron` is not enabled on the current Supabase free-tier database and `CRON_SECRET` is unset, so order progression occurs automatically on track/list/SSE reads rather than an autonomous background cron.
- **Password recovery delivery:** Brevo custom SMTP (`smtp-relay.brevo.com:587`) and redirect URLs are configured, but live inbox email delivery and full end-to-end reset completion have not been manually verified.
- **Vercel Dashboard metadata:** Deployment ID / SHA badge in the Vercel Dashboard could not be directly inspected because the browser session had expired (`vercel.com/login`).
- **Tablet edge case:** At exactly `768px` width, the pre-existing `AppHeader` slightly clips the right edge of `Sign out`.

## Demo Instructions

See [DEMO_SCRIPT.md](DEMO_SCRIPT.md) for the 2–3 minute demo script and [FINAL_SUBMISSION_CHECKLIST.md](FINAL_SUBMISSION_CHECKLIST.md) for the submission checklist and 20-minute technical walkthrough guide.

## AI Usage Disclosure

AI coding and image-generation assistants were used during development for implementation hardening, automated tests, documentation drafting, and editorial food-image asset creation. All SQL migrations, safety constraints, MCP authentication checks, and UI/image mappings were verified deterministically prior to release. Live AI ordering (`POST /api/genie`) uses server-side Gemini strictly behind deterministic safety checks and PostgreSQL-enforced approval gates.

## License

Private project — not yet licensed for public redistribution.
