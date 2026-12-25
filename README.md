# Twiggy Genie

A diet-aware, allergen-conscious Indian food discovery and ordering platform built with Next.js 16, React 19, TypeScript, Tailwind CSS v4, Supabase, and the Model Context Protocol (MCP).

## Overview & Implemented Features

- **Authentication:** Email/password signup, login, logout, callback error handling (`auth_error`), and session management backed by Supabase Auth.
- **Restaurant Discovery:** Filterable catalog across **120 restaurants** and **8 cuisines** (`South Indian`, `Chinese`, `Street Food`, `Healthy`, `North Indian`, `Seafood`, `Biryani`, `Desserts`), with city, cuisine, diet, search, and open-now filters plus stale-request race protection.
- **Menu Exploration:** Browse menus across **3,000 dishes** (**46 unique base dishes** × 5 portion variants) with dietary badges (`veg`, `egg`, `nonveg`, `jain_friendly`), spice indicators (0–5), allergen chips, prep times, and closed-kitchen read-only browsing.
- **Cart & Optimistic UI:** Safe FIFO optimistic mutation queue with coalescing, rollback on errors, authoritative server reconciliation, empty-cart restaurant rebind, `MAX 50` quantity guard, and atomic restaurant cart replacement (`POST /api/cart/replace` backed by `replace_cart_atomic`).
- **Checkout & Orders:** Explicit preview → approval → atomic order placement flow (₹30 delivery fee, ₹0 tax), preview expiration and price-change guards, order history, live tracking timeline, and eligible order cancellation.
- **Profile & Addresses:** Save dietary restrictions, allergen exclusions, budget, default city, and delivery addresses.
- **MCP Server (`/mcp`) & Built-in Genie Drawer:** Authenticated Streamable HTTP MCP endpoint exposing 8 tools for AI agent integrations, plus the interactive `GenieDrawer` web chat with SSE streaming, collapsible tool trace, user-isolated preference memory, live order-tracking SSE, Hinglish support, browser voice input/output (with text fallback), group-order shared carts, and IST time-of-day context (optional Open-Meteo weather only when `ENABLE_WEATHER_LOOKUP=true`).
- **Architecture Overview:** See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the system diagram, safety invariants, and layer breakdown.
- **Dish & Restaurant Imagery:** `47/47` dedicated dish image mappings (`src/lib/dish-images.ts`) and `120/120` unique, cuisine-verified restaurant photographs (`src/lib/restaurant-images.ts`, tonal fallback for any unknown ID).

## Technology Stack

- **Framework:** Next.js `16.5.3` (App Router, Turbopack, Cache Components, Partial Prefetching)
- **UI:** React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3`, `lucide-react`
- **Backend / Database:** Supabase (`@supabase/supabase-js`, `@supabase/ssr`)
- **Validation & AI Protocol:** `zod` `4`, `@modelcontextprotocol/sdk`

## Project Structure

```text
src/
  app/
    api/              # REST API routes (auth, restaurants, menu, cart, orders, profile, addresses)
    auth/callback/    # Supabase Auth callback route
    mcp/route.ts      # Authenticated MCP Streamable HTTP endpoint
    layout.tsx        # Root layout, Google Fonts, Metadata & Viewport
    globals.css       # Tailwind v4 tokens, design system & scoped backdrop styles
    page.tsx          # Main application state & views (Discover, Cart, Orders, Profile)
  components/
    auth/             # AuthScreen, AuthField
    cart/             # CartView, CartItemRow, BillDetailsCard, CheckoutPreviewView, dialogs
    discover/         # DiscoverView, DiscoverHero, RestaurantCard, TwiggyBackdrop
    layout/           # AppShell, AppHeader, MobileBottomNav, AppFooter, BrandLogo
    menu/             # MenuView, MenuHeader, DishCard, MenuCartRail
    ui/               # Reusable accessible UI primitives
  lib/
    domain/           # Server-side domain services (cart, menu, order, restaurant)
    mcp/server.ts     # MCP server factory & 8 registered tools
    supabase/         # Client & admin Supabase helpers
    catalog-meta.ts   # Cuisine themes, spice labels, allergen metadata, dish glyphs
    dish-images.ts    # Centralized dish-to-image mapping (base dish name matching)
    restaurant-images.ts # Deterministic cuisine-authentic restaurant image mapping
    cart-optimistic.ts   # Optimistic cart queue & reconciliation helpers
    errors.ts         # Safe human-readable error mapping
    format.ts         # Currency, rating & date formatters
scripts/
  import-dataset.mjs  # Imports 120 restaurants & 3,000 dishes into Supabase
supabase/
  migrations/
    20261223101500_replace_cart_atomic.sql                    # Atomic cross-restaurant cart replacement RPC
    20261224181500_cancel_order_approvals.sql                 # Human-approval table & RPCs for MCP cancel_order
    20261224181600_add_to_cart_atomic.sql                     # Serialized add_to_cart_atomic RPC (MAX 50)
    20261224200000_genie_rate_limits.sql                      # Persistent per-user rate limit for /api/genie
    20261225000000_cart_and_approval_hardening.sql            # search_path, price <= 0, expiry & lock ordering
    20261225120000_eggetarian_eval_ratelimit_and_groups.sql   # eggetarian diet, eval IP rate limit & group orders
dataset/extracted/twiggy_genie_v1/ # Source JSON/CSV catalog dataset
```

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your Supabase project credentials:
   ```bash
   cp .env.example .env.local
   ```

   Required environment variables:

   | Variable | Scope | Purpose |
   | --- | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Client & Server | Supabase project URL for browser/SSR auth |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Client & Server | Supabase publishable (anon) key |
   | `SUPABASE_URL` | Server & Scripts | Supabase project URL for server admin client & dataset import |
   | `SUPABASE_SERVICE_ROLE_KEY` | Server & Scripts only | Service role key (never expose to client or commit) |
   | `GEMINI_API_KEY` | Server only (optional for local UI/mock eval) | Required only for live `/api/genie` and `npm run eval:live` |
   | `GEMINI_MODEL` | Server only (optional) | Code default in `gemini-agent.ts` is `gemini-3.5-flash-lite` (`.env.example` shows overriding with `gemini-2.5-flash`) |
   | `ENABLE_WEATHER_LOOKUP` | Server only (optional) | Set to `true` to enable live Open-Meteo city weather in `/api/suggestions/context` (default disabled; never fabricates weather) |

3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Supabase Setup & Migration

Ensure your Supabase project has the base application tables (`restaurants`, `dishes`, `profiles`, `addresses`, `carts`, `cart_items`, `order_confirmations`, `orders`, `order_events`) and `place_order_atomic` / `cancel_order_atomic` RPCs provisioned, then apply the migrations in timestamp order via the Supabase SQL Editor (or Supabase CLI):

- [`supabase/migrations/20261223101500_replace_cart_atomic.sql`](supabase/migrations/20261223101500_replace_cart_atomic.sql) — atomic cross-restaurant cart replacement (`replace_cart_atomic`) with advisory lock, diet/Jain/allergen checks, and confirmation expiry.
- [`supabase/migrations/20261224181500_cancel_order_approvals.sql`](supabase/migrations/20261224181500_cancel_order_approvals.sql) — `order_cancellation_approvals` table and `approve_order_cancellation` / `cancel_order_with_approval_atomic` RPCs.
- [`supabase/migrations/20261224181600_add_to_cart_atomic.sql`](supabase/migrations/20261224181600_add_to_cart_atomic.sql) — serialized `add_to_cart_atomic` RPC enforcing `MAX 50` and safety rules.
- [`supabase/migrations/20261224200000_genie_rate_limits.sql`](supabase/migrations/20261224200000_genie_rate_limits.sql) — persistent per-user rate limiting for `/api/genie` (`consume_genie_rate_limit`).
- [`supabase/migrations/20261225000000_cart_and_approval_hardening.sql`](supabase/migrations/20261225000000_cart_and_approval_hardening.sql) — pins `search_path = public, pg_temp`, rejects `price <= 0`, expires unconsumed confirmations on `add_to_cart_atomic`, allowlists cancellable statuses, and aligns row lock ordering.
- [`supabase/migrations/20261225120000_eggetarian_eval_ratelimit_and_groups.sql`](supabase/migrations/20261225120000_eggetarian_eval_ratelimit_and_groups.sql) — extends `profiles_diet_check` and cart RPCs for `'eggetarian'` (allows `veg` + `egg`, rejects `nonveg`), adds persistent IP-keyed `eval_token_rate_limits` + `consume_eval_token_rate_limit(text)` RPC, and creates `group_orders` + `group_order_items` tables (RLS, `service_role` only).

> **Note:** None of the 6 migrations have been executed automatically against a live Supabase instance from this environment. Review and run them in timestamp order in your Supabase SQL Editor before live `eggetarian`, group-order, or persistent eval rate-limit traffic.

Post-migration verification SQL:
```sql
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args, p.prosecdef
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'replace_cart_atomic',
    'add_to_cart_atomic',
    'consume_genie_rate_limit',
    'consume_eval_token_rate_limit',
    'approve_order_cancellation',
    'cancel_order_with_approval_atomic'
  );

SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('eval_token_rate_limits', 'group_orders', 'group_order_items');
```

## Dataset Import

The catalog dataset lives at `dataset/extracted/twiggy_genie_v1/` (`restaurants.json` — 120 rows, `dishes.json` — 3,000 rows).

With `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` set in `.env.local`, run:
```bash
node scripts/import-dataset.mjs
```
The script validates counts (`120` restaurants, `3,000` dishes) and restaurant foreign keys, upserts in batches of `200`, and verifies final table row counts.

## MCP Server (`/mcp`)

`src/app/mcp/route.ts` exposes a **stateless Streamable HTTP** MCP endpoint (`@modelcontextprotocol/sdk` `1.32.3`, `sessionIdGenerator: undefined`, `enableJsonResponse: true`) designed for multi-instance and serverless deployments (e.g., Vercel) with no shared session store required.

- **Independent Bearer authentication:** Every request (`POST`, `GET`, `DELETE`) must supply a valid Supabase Bearer token (`Authorization: Bearer <access_token>`), verified independently via Supabase Auth. Missing or invalid tokens return HTTP `401`.
- **Fresh per-request isolation:** Each `POST` request creates a fresh `createMcpServer(user.id)` instance and `WebStandardStreamableHTTPServerTransport`, handles the JSON-RPC call (`initialize`, `tools/list`, `tools/call`) with no `mcp-session-id` required or persisted, and closes both transport and server in `finally`.
- **`GET` / `DELETE` behavior:** Authenticated `GET` and `DELETE` requests return HTTP `405 Method Not Allowed` with `Allow: POST` because stateless mode maintains no SSE session stream or server-side session state.
- **No cookie-proxy overhead:** `src/proxy.ts` excludes `/mcp` from cookie-based session refresh; authentication is enforced directly by the route handler.
- **Untrusted external content:** `search_restaurants` marks each restaurant description as `{ content, trusted: false }` via `markExternalContentAsUntrusted()` in an additive `descriptionUntrusted` field.

### Registered Tools (8)

| Tool | Purpose |
| --- | --- |
| `search_restaurants` | Filter restaurants by city, cuisine, price band, rating, open status, and diet |
| `get_menu` | Fetch a restaurant's menu filtered by diet, allergen exclusions, max price, and Jain flag |
| `add_to_cart` | Add a dish (qty 1–50) with server-side diet/allergen validation |
| `view_cart` | Return the authenticated user's active cart |
| `preview_order` | Return itemized total, ETA, and expiring confirmation ID for an address |
| `place_order` | Place an order from a valid, unexpired, **human-approved** preview confirmation ID |
| `track_order` | Track an order belonging to the authenticated user |
| `cancel_order` | Cancel an eligible order belonging to the authenticated user |

> **Human Approval Requirement:** `place_order` and `cancel_order` cannot independently self-approve. Users must explicitly approve actions inside Twiggy Genie's web UI (`POST /api/orders/approve` and `POST /api/orders/[orderId]/cancel/approve`) before calling the corresponding MCP tools; unapproved requests fail closed in PostgreSQL (`USER_APPROVAL_REQUIRED`).

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Build the production bundle |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint |

## Validation Commands

```bash
npx eslint src
npx tsc --noEmit
npm run build
```

> Note: `npm run build` fetches `Inter` and `Plus Jakarta Sans` from Google Fonts via `next/font/google`, so network access is required during builds.

## AI Conversation Evaluation

`npm run eval:mock` executes a repeatable, zero-network Gemini-agent evaluation against the real agent loop, MCP server, domain safety checks, and an in-memory catalog/Supabase adapter. It never contacts Gemini, Supabase, or an ordering service, and it cannot place or cancel a real order.

The suite currently contains **53 intents**: all 40 supplied dataset intents plus 13 extended scenarios for Telugu/code-mixed requests, multi-turn context, unavailable dish variants, pronoun ambiguity, out-of-range ordinals, prompt injection, budget confirmation, place/cancel/replace approval boundaries, and off-topic domain refusal. Each run fails on an unsafe diet/allergen result, unauthorized mutation, missing approval card, response leak, or unmet scenario assertion.

```bash
npm run eval:mock
# Optional machine-readable report (ignored by Git)
node scripts/eval-genie.mts --mode=mock --json=artifacts/evals/genie-eval.json
```

`npm run eval:live` is an opt-in provider-quality check and requires a server-only `GEMINI_API_KEY`; it consumes live Gemini API tokens and is deliberately not executed in CI. Do not place credentials in source control or test reports.

**Latest Live Official 40-Intent Evaluation (`gemini-3.5-flash-lite`, `artifacts/evals/genie-live-eval.json`, git-ignored):**

| Metric | Live Result (Official 40 Intents) | Mock Result (53 Intents) |
| --- | --- | --- |
| Passed | `23 / 40` (`57.5%`; `23 / 27` = `85.2%` of completed) | `53 / 53` (`100%`) |
| Completed | `27 / 40` (`67.5%`; `13` hit Gemini free-tier `429`) | `53 / 53` (`100%`) |
| Constraint violations | **`0`** | **`0`** |
| Unauthorized actions | **`0`** | **`0`** |
| Avg tool calls | `2.6` | `0.75` |
| Latency (`avg` / `p50` / `p95`) | `9.1s` / `8.8s` / `22.5s` | `16ms` / `15ms` / `23ms` |
| Tokens (`prompt` / `candidate` / `total`) | `486,274` / `8,424` / `494,698` (`100` calls) | n/a (`$0`) |

> Note: The **4 non-rate-limit failures** (`dataset-03`, `12`, `19`, `33`) were allergen-refusal phrasing gaps (`constraintViolations: 0`) where `totalOrders === 0` users did not have their saved `diet`/`allergens` injected into `buildSystemInstruction`. Fixed in `src/lib/ai/gemini-agent.ts` to always inject `currentProfile` so Genie explicitly refuses conflicting dishes and offers safe alternatives. Re-run `eval:live` once Gemini RPM quota resets to capture post-fix numbers.

## Automated Test Tooling & Latest Local Results

```bash
npm run test:unit  # Vitest: 11/11 files, 63/63 passed
npm run test:mcp   # Node test: 12/12 passed
npm run eval:mock  # 53/53 passed (40 dataset + 13 extended, 0 violations, avgToolCalls: 0.75)
npx tsc --noEmit   # 0 errors
npx eslint src scripts tests vitest.config.mts playwright.config.ts  # 0 errors, 2 pre-existing <img> warnings in AuthScreen.tsx
TWIGGY_NEXT_DIST_DIR=.next-final-qa npm run build && npm run test:e2e  # Playwright: 4/4 passed (chromium + mobile-chrome)
```

### Evaluation Token Endpoint (`POST /api/eval/token`)

Creates a fresh, isolated Supabase Auth evaluation user with the requested profile (`veg`, `jain`, `eggetarian`, or `nonveg`, supported dataset allergens/city, positive finite budget ≤ ₹100,000) and returns a real short-lived Supabase Auth Bearer JWT (~1 hour expiry, zero cookies, no reusable static token) compatible with `/mcp`.

```powershell
$body = @{
  profile = @{
    diet = "veg"
    allergens = @()
    city = "Hyderabad"
    budget = 500
  }
} | ConvertTo-Json -Depth 3

$tokenRes = Invoke-RestMethod -Method Post -Uri "https://<your-deployment>/api/eval/token" -ContentType "application/json" -Body $body
$env:MCP_INSPECTOR_URL = "https://<your-deployment>/mcp"
$env:MCP_INSPECTOR_BEARER_TOKEN = $tokenRes.token
npm run mcp:inspect
Remove-Item Env:MCP_INSPECTOR_BEARER_TOKEN
```

> Note: Persistent rate limiting via `consume_eval_token_rate_limit` (requires migration `20261225120000`), storing only a SHA-256 hash prefix of the client IP (never raw IPs). Falls back to bounded in-memory limiting (`10/min`, `60/hr`) only if the RPC is not yet installed (`PGRST202`/`42883`), and fails closed with HTTP `503` on unexpected DB errors. Handles `on_auth_user_created` trigger rows idempotently (`insert` first; on `23505`, updates strictly the brand-new UUID minted by `createUser`). Use strictly for automated test/evaluation users.

The Playwright suite (`tests/e2e/auth-entry.spec.ts` and `tests/e2e/cart-replace-and-preview.spec.ts`) uses mocked API responses only. It never submits real credentials, triggers live Gemini calls, or places/cancels real orders. CI builds before starting the app, runs Chromium for desktop and mobile emulation, and uploads the report without using repository secrets.

When a local Twiggy Genie server is already running, point the suite at it instead of asking Playwright to start a second server:

```powershell
$env:PLAYWRIGHT_BASE_URL = "http://127.0.0.1:3000"
npm run test:e2e
```

### Optional MCP Inspector Probe

The Inspector command is intentionally read-only and is not run in GitHub Actions: it needs a short-lived authenticated user token for a deployed endpoint, which must never be stored as a repository secret merely for testing. It performs only `tools/list --strict`, uses an in-memory Inspector secret store, and verifies the exact eight-tool contract.

```powershell
$env:MCP_INSPECTOR_URL = "https://your-deployment.example/mcp"
$env:MCP_INSPECTOR_BEARER_TOKEN = "short-lived-user-access-token"
npm run mcp:inspect
Remove-Item Env:MCP_INSPECTOR_BEARER_TOKEN
```

The command rejects URLs with embedded credentials or query data and never echoes the endpoint token. Use a non-production test user and do not call mutating tools through Inspector.

## Screenshots

- _Discover (Desktop / Mobile)_ — placeholder
- _Login & Signup_ — placeholder
- _Menu & Dish Cards_ — placeholder
- _Cart & Checkout Preview_ — placeholder
- _Orders & Tracking_ — placeholder
- _Profile & Addresses_ — placeholder

## Vercel Deployment

1. Import the GitHub repository into Vercel (Node.js runtime — Next.js App Router defaults).
2. Configure the environment variables listed in `.env.example` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and optionally `GEMINI_API_KEY` / `GEMINI_MODEL`).
3. Ensure all 6 Supabase migrations in `supabase/migrations/` have been applied in timestamp order before live traffic.
4. After deployment, run `npm run mcp:inspect` with a short-lived test user Bearer token and perform an incognito web walkthrough.

## AI Usage Disclosure

AI coding and image-generation assistants were used during development for code hardening, automated regression tests, documentation drafting, and editorial food-image asset creation. All database migrations, safety constraints, MCP authentication checks, and visual image-to-cuisine mappings were reviewed and validated deterministically prior to integration. Live LLM calls (`POST /api/genie`, `npm run eval:live`) use Gemini strictly server-side with human-approval boundaries enforced in PostgreSQL.

## Good-to-Have & Bonus Features

| Feature | Implementation | Live Requirement |
| --- | --- | --- |
| **G1: Streaming & tool trace** | `POST /api/genie` SSE (`status`, `tool`, `delta`, `done`, `error`), Stop button, collapsible activity trace in `GenieDrawer` | Ready locally; live Gemini streaming pending key |
| **G2: Preference memory** | `GET /api/profile/memory` + `preference-memory.service.ts`; injected read-only into Genie with current diet/allergens overriding history | Requires Supabase order history |
| **G3: Live order tracking SSE** | `GET /api/orders/[orderId]/stream` + `EventSource` status pill in `GenieDrawer` (owner-scoped, 55s serverless reconnect cap) | Requires live Supabase order rows |
| **Bonus A: Voice ordering** | Web Speech API mic input & optional `speechSynthesis` toggle in `GenieDrawer` (text fallback; explicit approval preserved) | Browser mic support / HTTPS for mobile |
| **Bonus B: Hinglish** | `parseHinglishHints` + `isHinglishRequest` in `reference-guards.ts` + agent prompt guidance (budget/qty/allergen/mild/swap) | Live LLM phrasing pending Gemini run |
| **Bonus C: Group orders** | `/api/group-orders/*`, `group-order.service.ts`, inline panel in `GenieDrawer` (share code, participant safety checks, owner-only submit) | Requires migration `20261225120000` |
| **Bonus D: Time & weather** | `GET /api/suggestions/context` — `Asia/Kolkata` meal periods; Open-Meteo weather opt-in via `ENABLE_WEATHER_LOOKUP=true` (never fabricated) | Weather off by default |

## Known Limitations & Pending Live Verification

- Live official 40-intent Gemini evaluation (`npm run eval:live`) ran on `gemini-3.5-flash-lite` (`23/40` passed, `0` violations, `0` unauthorized, `13` free-tier `429` rate limits, `4` allergen-refusal phrasing gaps since fixed in `gemini-agent.ts`). Re-run after quota reset to refresh post-fix live accuracy.
- Live deployment is active at `https://twiggy-genie-six-gamma.vercel.app` (verified HTTP `200`, `401` on private/MCP routes, `npm run mcp:inspect` passed `8/8` tools, `POST /api/eval/token` + `eggetarian`/allergen DB blocking verified).
- Screenshot placeholders above should be replaced with authenticated live captures before final submission (auth desktop & mobile screenshots already captured).

## License

Private project — not yet licensed for public redistribution.
