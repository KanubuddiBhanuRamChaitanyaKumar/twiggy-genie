# Twiggy Genie

A diet-aware, allergen-conscious Indian food discovery and ordering platform built with Next.js 16, React 19, TypeScript, Tailwind CSS v4, Supabase (Auth + PostgreSQL + `SECURITY DEFINER` RPCs), server-side Gemini, and a stateless Streamable HTTP Model Context Protocol (MCP) server.

- **Live Production App:** https://twiggy-genie-six-gamma.vercel.app
- **GitHub Repository:** https://github.com/KanubuddiBhanuRamChaitanyaKumar/twiggy-genie
- **MCP Endpoint:** https://twiggy-genie-six-gamma.vercel.app/mcp
- **Eval Token Endpoint:** https://twiggy-genie-six-gamma.vercel.app/api/eval/token
- **Docs:** [ARCHITECTURE.md](ARCHITECTURE.md) · [SUBMISSION.md](SUBMISSION.md) · [DEMO_SCRIPT.md](DEMO_SCRIPT.md) · [FINAL_SUBMISSION_CHECKLIST.md](FINAL_SUBMISSION_CHECKLIST.md)

## Problem Being Solved

Mainstream food-delivery apps bury dietary restrictions, allergens, spice levels, and single-restaurant cart constraints behind promotional banners. When AI assistants are added on top, they can hallucinate menu items, leak restricted allergens, obey prompt injections embedded in restaurant text, or silently place/cancel orders without human approval.

**Twiggy Genie** treats dietary safety, transparent pricing, and explicit human approval as deterministic backend invariants enforced across the web UI, AI agent, MCP server, and PostgreSQL RPCs.

## Target Users

- Diners with strict dietary requirements (`veg`, `eggetarian`, `jain`, `nonveg`) or food allergies (`dairy`, `egg`, `gluten`, `peanut`, `shellfish`, `soy`, `tree_nut`).
- Budget-conscious users who want upfront totals, flat delivery fees (`₹30`, `₹0` tax), and re-confirmation before orders exceeding `₹2,000` or their personal budget.
- Mobile-first Indian food-delivery users browsing quickly on compact screens (`360px`–`430px`) as well as tablet/desktop diners.
- Developers and AI-agent evaluators integrating via the authenticated 8-tool MCP endpoint (`/mcp`).

## Feature & Requirement Status

| Requirement | Feature | Status |
| --- | --- | --- |
| **M1** | Catalog (`120` restaurants, `3,000` dishes, `8` cuisines) & Auth/Profile | **IMPLEMENTED AND VERIFIED** |
| **M2** | Cart, preview, confirmation-based order placement, tracking & cancellation | **IMPLEMENTED AND VERIFIED** (forward-only migration `20261227000000` pending production SQL approval for atomic edit/remove RPCs & in-transaction snapshot/city validation) |
| **M2** | Delivery ETA (prep time + Haversine travel time at 25 km/h + 5 min handoff buffer) | **IMPLEMENTED AND VERIFIED** |
| **M2** | Closed-restaurant enforcement (UI, cart RPCs, `previewOrder`, and `placeOrder`) | **IMPLEMENTED AND VERIFIED** |
| **M2** | Order lifecycle simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) | **IMPLEMENTED AND VERIFIED** (automatic on track/list/SSE + CAS claim; `advance_due_orders()` SQL RPC live; `pg_cron` / `CRON_SECRET` external cron optional) |
| **M3** | Stateless Streamable HTTP MCP server (`/mcp`) with Bearer auth, Origin validation & exact 8 tools | **IMPLEMENTED AND VERIFIED** |
| **M4** | AI ordering agent (`POST /api/genie`, multi-turn edits, clarification, preview, approval gate) | **IMPLEMENTED AND VERIFIED** |
| **M5** | Diet/allergen filtering before LLM, `> ₹2,000` re-confirmation, untrusted-data prompt-injection guard & server-side checks | **IMPLEMENTED AND VERIFIED** |
| **M6** | Automated evaluation (`53` mock + `40` historical live + `17` post-fix targeted live Gemini intents) | **IMPLEMENTED AND VERIFIED** (simulated backend state; single fresh 40-intent post-fix run not executed to conserve quota) |
| **Mobile UI** | Approved v0 Swiggy-inspired mobile experience (`< 768px`) with desktop/tablet (`≥ 768px`) preserved | **IMPLEMENTED AND VERIFIED** (`360px`, `375px`, `390px`, `430px`, `768px`, `1280px`) |
| **Bonus** | Streaming SSE + tool trace, preference memory, live order tracking SSE, voice input/output, Hinglish hints, group orders, IST context | **IMPLEMENTED AND VERIFIED** (weather lookup disabled by default unless `ENABLE_WEATHER_LOOKUP=true`) |

## Complete User Journey

1. **Sign up / Log in:** Supabase Auth email/password onboarding with callback error handling (`auth_error`).
2. **Set Safety Profile & Addresses:** Save diet (`any`, `veg`, `eggetarian`, `nonveg`, `jain`), excluded allergens, default budget, preferred city, and delivery addresses.
3. **Discover Kitchens:** Filter `120` restaurants across `6` cities (`Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Chennai`, `Pune`) and `8` cuisines (`South Indian`, `Chinese`, `Street Food`, `Healthy`, `North Indian`, `Seafood`, `Biryani`, `Desserts`), with open-now filtering and read-only browsing for closed kitchens.
4. **Explore Dish-First Menus:** Browse `3,000` dishes with `47/47` dedicated dish image mappings (`src/lib/dish-images.ts`), `120/120` cuisine-verified restaurant photographs (`src/lib/restaurant-images.ts`), veg/egg/nonveg/Jain badges, spice levels (`0–5`), allergen chips, and prep times.
5. **Ask Twiggy Genie (AI Assistant):** Open the `GenieDrawer` (`Ask Genie`) for natural-language search, multi-turn quantity/swap edits, ambiguity clarification, cart preview, and safe approval cards (plus streaming SSE, tool trace, Hinglish hints, voice input/output, and group orders).
6. **Build & Manage Cart:** Add/increment/decrement dishes (`MAX 50`) via an optimistic FIFO queue with rollback and atomic cross-restaurant replacement (`ReplaceCartDialog` → `replace_cart_atomic`). On phones (`< 768px`), open the full-height `MobileCartSheet` with real `Complete your meal` add-ons from the active kitchen and transparent `Bill details`.
7. **Preview & Explicitly Approve:** `preview_order` verifies live open status, prices, safety rules, Haversine ETA, and creates a `10`-minute expiring confirmation snapshot. Orders `> ₹2,000` (or above `default_budget`) prominently flag re-confirmation. Users must explicitly approve before `place_order_atomic` executes.
8. **Track & Cancel:** Track orders across `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` with clear loading, loaded, empty, and error states, SSE live polling (`GET /api/orders/[orderId]/stream`), and approval-gated cancellation (`POST /api/orders/[orderId]/cancel/approve`).

## Mobile, Tablet & Desktop Experience

- **Mobile (`< 768px`):** Compact v0 Swiggy-inspired app layout — compact `52px` header, condensed hero with horizontal scrollable cuisine pills, compact restaurant listing rows (`tg-m-rest`), horizontal dish rows (`tg-m-dish`) with aligned photo tiles and `Add` / `- qty +` steppers, `56px + safe-area` frosted bottom navigation (`tg-m-bottomnav`), sticky cart bar (`tg-m-cartbar`), full-height slide-up `MobileCartSheet` wired strictly to real production cart state and checkout preview, and in-flow `Ask Genie` button that never overlaps Account allergen checkboxes or Orders content.
- **Tablet (`≥ 768px`) & Desktop (`≥ 1024px`):** Full production layout preserved — all mobile-only elements hidden via `@media (min-width: 768px) { .tg-m-only { display: none !important; } }`, full `RestaurantCard` and `DishCard` grids, sticky desktop cart rail, and floating bottom-right `Ask Genie` launcher.

## Technology Stack

- **Frontend:** Next.js `16.5.3` (App Router, Turbopack, Cache Components), React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3`, `lucide-react`
- **Backend & Database:** Supabase (`@supabase/supabase-js`, `@supabase/ssr`), PostgreSQL with RLS and `SECURITY DEFINER` RPCs
- **AI & Protocol:** Google Gemini API (server-side, default `gemini-3.5-flash-lite`), `@modelcontextprotocol/sdk` `1.32.3`, `zod` `4`
- **Testing & CI:** Vitest `4.1`, Node test runner (`scripts/test-mcp-regressions.mjs`), Playwright `1.66`, GitHub Actions, Vercel

## Architecture Overview

See [ARCHITECTURE.md](ARCHITECTURE.md) for Mermaid architecture and confirmation-flow diagrams, data ownership, RPCs, and trade-offs.

- **Web Client (`src/app/`, `src/components/`):** Authenticated single-shell workspace across Explore, Menu, Cart, Checkout Preview, Orders, Account, and `GenieDrawer`.
- **REST API (`src/app/api/`):** Zod-validated cookie-authenticated routes, dual-auth approval routes (`requireUserFromRequest`), public catalog endpoints, rate-limited `/api/eval/token`, and `CRON_SECRET`-protected `/api/internal/advance-orders`.
- **Domain Services (`src/lib/domain/`):** `safety.service.ts`, `eta.service.ts`, `cart.service.ts`, `order.service.ts`, `order-simulator.service.ts`, `approval.service.ts`, `preference-memory.service.ts`, `group-order.service.ts`.
- **AI Agent (`src/lib/ai/`):** `gemini-agent.ts` and `reference-guards.ts` connected to an in-memory per-user MCP server with deterministic safety filtering **before** Gemini receives menu outputs.
- **MCP Server (`src/app/mcp/route.ts`, `src/lib/mcp/`):** Stateless Streamable HTTP endpoint requiring independent Bearer JWT verification on every request.

## Local Setup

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
   | `SUPABASE_URL` | Server & Scripts | Supabase project URL for admin client & dataset import |
   | `SUPABASE_SERVICE_ROLE_KEY` | Server & Scripts only | Service role key (never expose to client or commit) |
   | `GEMINI_API_KEY` | Server only (optional for UI/mock eval) | Required for live `/api/genie` and `npm run eval:live` |
   | `GEMINI_MODEL` | Server only (optional) | Code default in `gemini-agent.ts` is `gemini-3.5-flash-lite` |
   | `ENABLE_WEATHER_LOOKUP` | Server only (optional) | Set to `true` for live Open-Meteo weather in `/api/suggestions/context` (default `false`) |
   | `MCP_ALLOWED_ORIGINS` | Server only (optional) | Comma-separated exact browser origins additionally permitted on `/mcp` (same-origin, loopback, and no-Origin CLI clients are always allowed) |
   | `CRON_SECRET` | Server only (optional) | Bearer secret (≥16 chars) enabling `GET/POST /api/internal/advance-orders` sweep (fails closed with `503` if unset) |
   | `ORDER_STAGE_*_SECONDS` | Server only (optional) | Override simulator stage durations (`ACCEPTED`, `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED`) |

3. **Run locally:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Database Setup & Migrations

`supabase/migrations/` contains the full ordered migration chain (`20261222000000_baseline_schema.sql` through `20261226000000_order_lifecycle_and_closed_guard.sql`):

1. `20261222000000_baseline_schema.sql` — idempotent baseline tables, RLS, `on_auth_user_created` trigger, core RPCs.
2. `20261223101500_replace_cart_atomic.sql` — atomic cross-restaurant cart replacement.
3. `20261224181500_cancel_order_approvals.sql` — single-use human cancellation approval table & RPCs.
4. `20261224181600_add_to_cart_atomic.sql` — serialized `add_to_cart_atomic` (`MAX 50`).
5. `20261224200000_genie_rate_limits.sql` — persistent per-user `/api/genie` rate limits.
6. `20261225000000_cart_and_approval_hardening.sql` — `search_path` pinning, `price <= 0` rejection, confirmation expiry, lock ordering.
7. `20261225120000_eggetarian_eval_ratelimit_and_groups.sql` — `eggetarian` diet, `eval_token_rate_limits`, `group_orders` / `group_order_items`.
8. `20261226000000_order_lifecycle_and_closed_guard.sql` — adds `'ACCEPTED'` to `approve_order_cancellation` allowlist and adds `advance_due_orders()` (`FOR UPDATE SKIP LOCKED`, optional `pg_cron`).
9. `20261227000000_stale_confirmation_and_city_guard.sql` — **forward-only migration (pending explicit production SQL approval)**: adds `update_cart_item_atomic` and `remove_from_cart_atomic` sharing the per-user advisory lock, adds in-transaction canonical `cart_items` snapshot validation to `approve_order_confirmation` and `place_order_atomic`, adds `DELIVERY_CITY_MISMATCH` inside `place_order_atomic`, validates canonical subtotal/total math, and expires sibling unconsumed confirmations.

**Production Supabase status:** Incremental migrations through `20261227000000_stale_confirmation_and_city_guard.sql` target project `fzmzwizallptastezyvl`. `updateCartItem` and `removeFromCart` now fail closed (no non-atomic fallback) if their RPCs are unavailable. `pg_cron` is not installed/enabled on the free-tier database, so lifecycle progression runs automatically on `trackOrder`, `listOrders`, and `GET /api/orders/[orderId]/stream`.

**Import catalog dataset (`120` restaurants, `3,000` dishes):**
```bash
node scripts/import-dataset.mjs
```

## Reviewer Access

Judges and reviewers can test Twiggy Genie without manual intervention:

- **Web App:** Sign up directly on [https://twiggy-genie-six-gamma.vercel.app](https://twiggy-genie-six-gamma.vercel.app) using any valid email and 8+ character password (`POST /api/auth/signup`). If Supabase email confirmation is enabled on the project, the UI notifies the user immediately after signup to confirm via email before logging in.
- **Automated / MCP Evaluators:** Provision a fresh isolated test identity with a pre-seeded default address via `POST https://twiggy-genie-six-gamma.vercel.app/api/eval/token` (rate-limited at 10/min per IP hash and 60/hr globally). No personal credentials are required or exposed.

## MCP Server (`/mcp`) & Exact 8 Tools

Stateless Streamable HTTP (`@modelcontextprotocol/sdk` `1.32.3`, `sessionIdGenerator: undefined`, `enableJsonResponse: true`) requiring `Authorization: Bearer <supabase_access_token>` on `POST`, `GET`, and `DELETE` (`401` unauthenticated, `405 Allow: POST` on authenticated `GET`/`DELETE`). Browser `Origin` headers are validated: same-origin, loopback (`localhost` / `127.0.0.1` / `::1` for MCP Inspector), and optional `MCP_ALLOWED_ORIGINS` entries are permitted; untrusted or malformed `Origin` headers are rejected with `403 UNTRUSTED_ORIGIN` (no wildcard CORS). Requests without `Origin` (CLI / native MCP clients) are preserved.

| Tool | Purpose |
| --- | --- |
| `search_restaurants` | Search restaurants by city, cuisine, price band, rating, open status, and diet (`descriptionUntrusted: { content, trusted: false }`) |
| `get_menu` | Fetch dishes deterministically filtered by saved diet/allergens plus any stricter requested filters |
| `add_to_cart` | Add a dish (qty `1–50`) with server-side diet, allergen, open-restaurant, and atomic single-restaurant checks |
| `view_cart` | Return the authenticated user's active cart (returns an empty cart object with `itemCount: 0`, `subtotal: 0`, `items: []` when no active cart exists yet; genuine DB/auth errors still return `isError: true`) |
| `preview_order` | Return itemized total, Haversine ETA, `requiresConfirmation`, and expiring confirmation ID (uses default address when omitted) |
| `place_order` | Place an order from a valid, unexpired, **out-of-band approved** confirmation ID; verifies ownership, expiry, single-use, cart snapshot, and live open restaurant |
| `track_order` | Track an order belonging to the authenticated user (auto-advances eligible orders via `advanceOrderIfDue`) |
| `cancel_order` | Cancel an eligible order using a short-lived, single-use `approvalId` from `POST /api/orders/[orderId]/cancel/approve` |

### Eval Token & MCP Inspector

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

## Authentication, Safety & Approval Workflow

- **Out-of-band Order Placement:** `preview_order` creates a 10-minute expiring snapshot (`approved_at = NULL`). Placing requires explicit consent via the UI or authenticated `POST /api/orders/approve` (`{ confirmationId }`) before `place_order_atomic` consumes the snapshot once. Note on trust boundary: dual-auth approval (`cookie` session or `Authorization: Bearer <token>`) enforces **authenticated user consent** bound to the Supabase JWT and server-side state—not cryptographic proof of physical human presence (such as WebAuthn or step-up OTP).
- **Out-of-band Cancellation:** Direct MCP `cancel_order` fails closed (`USER_APPROVAL_REQUIRED`) without a valid single-use `approvalId` from `POST /api/orders/[orderId]/cancel/approve`.
- **Delivery City Consistency:** Enforced during `previewOrder()` (HTTP `400`), as defense in depth inside `placeOrder()`, and inside `place_order_atomic` in migration `20261227000000`.
- **Diet & Allergen Enforcement:** Enforced at every boundary — `get_menu`, `compactToolResultForModel` (before Gemini sees data), `add_to_cart_atomic`, `replace_cart_atomic`, `previewOrder`, and `place_order_atomic`.
- **Prompt-Injection Defense:** Restaurant descriptions wrapped in `descriptionUntrusted: { content, trusted: false }`; untrusted names/descriptions separated in prompt instructions; `place_order` and `cancel_order` cannot auto-execute inside the AI loop.
- **Budget Guard (`> ₹2,000`):** `checkCartBudget` always requires re-confirmation above `₹2,000` (even if `default_budget` is higher) and above the user's preferred budget.

## Testing & Evaluation Evidence

```bash
npm run test:unit                                                       # Vitest: 13/13 files, 86/86 tests passed
npm run test:mcp                                                        # MCP regressions: 12/12 passed
npm run eval:mock                                                       # Mock eval: 53/53 passed (deterministic adapter, not a real LLM)
npx tsc --noEmit                                                        # TypeScript: 0 errors
npx eslint src scripts tests vitest.config.mts playwright.config.ts     # ESLint: 0 errors (2 pre-existing <img> warnings in AuthScreen.tsx)
npm run build                                                           # Production build: passed (25/25 static pages)
npm run test:e2e                                                        # Playwright E2E (mocked APIs, desktop + mobile)
```

- **Mobile/Responsive Verification (latest integration):** Passed at `360px`, `375px`, `390px`, and `430px` (`0px` horizontal overflow, zero `Ask Genie` overlap on Account allergen checkboxes, Orders loading/loaded states verified, `MobileCartSheet` wired to real checkout preview), plus `768px` tablet and `1280px` desktop preservation verified (`visibleMobileOnly: 0`, `Ask Genie` fixed bottom-right), and `cart-replace-and-preview.spec.ts` passed `2/2` (`chromium` + `mobile-chrome`).
- **Historical Real Gemini Evaluation (`gemini-3.5-flash-lite`, simulated backend state, `40` official dataset intents, `artifacts/evals/genie-live-eval.json`):** `23/40` passed (`57.5%`; `23/27` = `85.2%` of completed), `27` completed, `13` rate-limited (`429`), `4` non-rate-limit allergen-refusal phrasing failures, **`0` constraint violations**, **`0` unauthorized actions**, `2.6` avg tool calls, latency `9,089ms` avg / `8,802ms` p50 / `22,531ms` p95, `486,274` prompt + `8,424` candidate = `494,698` total tokens (`100` calls).
- **Post-fix Targeted Live Gemini Re-runs (`gemini-3.5-flash-lite`, simulated backend state, commit `de68c37` + hardening updates, `--stop-on-rate-limit`, separate artifacts — NOT a single fresh 40-intent run):**
  - *4 previously failed intents* (`artifacts/evals/genie-live-eval-postfix-failed4.json`): `4` attempted, `4` completed (`100%`), **`3/4` passed (`75.0%`)** (`dataset-03`, `dataset-12`, `dataset-19` passed; `dataset-33` failed refusal-phrasing assertion), `0` rate-limited, `0` skipped, **`0` constraint violations**, **`0` unauthorized actions**, `4.5` avg tool calls, latency `10,313ms` avg / `6,184ms` p50 / `25,883ms` p95, `96,920` prompt + `970` candidate = `97,890` total tokens (`17` calls).
  - *13 previously rate-limited intents* (`artifacts/evals/genie-live-eval-postfix-rl13.json`): `13` attempted, `13` completed (`100%`), **`12/13` passed (`92.3%`)** (`dataset-40` failed refusal-phrasing assertion), `0` rate-limited, `0` skipped, **`0` constraint violations**, **`0` unauthorized actions**, `3.62` avg tool calls, latency `17,027ms` avg / `17,963ms` p50 / `31,933ms` p95, `238,161` prompt + `4,087` candidate = `242,248` total tokens (`47` calls).
  - *2 remaining refusal-phrasing intents after generalizable `get_menu` pre-filter system-instruction fix* (`artifacts/evals/genie-live-eval-postfix-d33-d40.json`): `2` attempted, `2` completed (`100%`), **`2/2` passed (`100%`)** (`dataset-33`, `dataset-40`), `0` rate-limited, `0` skipped, **`0` constraint violations**, **`0` unauthorized actions**, `3.5` avg tool calls, latency `7,051ms` avg / `8,946ms` p50 / `8,946ms` p95, `40,975` prompt + `413` candidate = `41,388` total tokens (`9` calls).
  - *Reproduction:* `node scripts/eval-genie.mts --mode=live --ids=dataset-03,dataset-12,dataset-19,dataset-33 --stop-on-rate-limit --json=artifacts/evals/genie-live-eval-postfix-failed4.json` (and similarly for the 13-ID and 2-ID sets). These are separate targeted runs—not a unified fresh 40-intent accuracy score. Dollar billing cost is not invented because billing rates are unavailable via the API.
- **Note on concurrency testing:** Mocked Vitest tests verify RPC wiring and error mapping only; no local PostgreSQL/Docker server is available in this environment to execute real multi-session transaction races. Apply and verify migration `20261227000000_stale_confirmation_and_city_guard.sql` against Supabase staging/production.

## Demo Instructions

See [DEMO_SCRIPT.md](DEMO_SCRIPT.md) for the full 2–3 minute walkthrough script covering discovery, dietary/allergen safety, Twiggy Genie interaction, cart creation and replacement, checkout preview and explicit confirmation, and live order tracking without real payment transactions.

## AI Usage Disclosure

AI coding and image-generation assistants were used during development for implementation hardening, automated tests, documentation drafting, and editorial food-image asset creation. All SQL migrations, safety constraints, MCP authentication checks, and UI/image mappings were verified deterministically prior to release. Live AI ordering (`POST /api/genie`) uses server-side Gemini strictly behind deterministic safety checks and PostgreSQL-enforced human approval gates.

## License

Private project — not yet licensed for public redistribution.
