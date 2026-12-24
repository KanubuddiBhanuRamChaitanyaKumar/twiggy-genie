# Twiggy Genie

A diet-aware, allergen-conscious Indian food discovery and ordering platform built with Next.js 16, React 19, TypeScript, Tailwind CSS v4, Supabase, and the Model Context Protocol (MCP).

## Overview & Implemented Features

- **Authentication:** Email/password signup, login, logout, callback error handling (`auth_error`), and session management backed by Supabase Auth.
- **Restaurant Discovery:** Filterable catalog across **120 restaurants** and **8 cuisines** (`South Indian`, `Chinese`, `Street Food`, `Healthy`, `North Indian`, `Seafood`, `Biryani`, `Desserts`), with city, cuisine, diet, search, and open-now filters plus stale-request race protection.
- **Menu Exploration:** Browse menus across **3,000 dishes** (**46 unique base dishes** × 5 portion variants) with dietary badges (`veg`, `egg`, `nonveg`, `jain_friendly`), spice indicators (0–5), allergen chips, prep times, and closed-kitchen read-only browsing.
- **Cart & Optimistic UI:** Safe FIFO optimistic mutation queue with coalescing, rollback on errors, authoritative server reconciliation, empty-cart restaurant rebind, `MAX 50` quantity guard, and atomic restaurant cart replacement (`POST /api/cart/replace` backed by `replace_cart_atomic`).
- **Checkout & Orders:** Explicit preview → approval → atomic order placement flow (₹30 delivery fee, ₹0 tax), preview expiration and price-change guards, order history, live tracking timeline, and eligible order cancellation.
- **Profile & Addresses:** Save dietary restrictions, allergen exclusions, budget, default city, and delivery addresses.
- **MCP Server (`/mcp`):** Authenticated Streamable HTTP MCP endpoint exposing 8 tools for AI agent integrations (note: there is no built-in voice/chat UI inside the web frontend).
- **Responsive Design System:** Plus Jakarta Sans + Inter typography, Forest (`#103D2C`) / Lime (`#C9EF78`) / Cream (`#F8F7F2`) tokens, iOS safe-area support (`viewportFit: "cover"`), accessible focus styles, and mobile bottom navigation.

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
    20261223101500_replace_cart_atomic.sql # Atomic cross-restaurant cart replacement RPC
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

3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Supabase Setup & Migration

Ensure your Supabase project has the base application tables (`restaurants`, `dishes`, `profiles`, `addresses`, `carts`, `cart_items`, `order_confirmations`, `orders`) and `place_order_atomic` RPC provisioned, then apply the atomic restaurant cart replacement migration via the Supabase SQL Editor (or Supabase CLI):

- Migration file: [`supabase/migrations/20261223101500_replace_cart_atomic.sql`](supabase/migrations/20261223101500_replace_cart_atomic.sql)
- Defines `public.replace_cart_atomic(p_user_id uuid, p_dish_id text, p_quantity integer DEFAULT 1)` with `SECURITY DEFINER`, per-user advisory lock, diet/Jain/allergen enforcement, `INVALID_DISH_PRICE` check, confirmation expiration, and execution restricted to `service_role`.

To verify the function exists with restricted permissions in Supabase SQL Editor:
```sql
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args, p.prosecdef
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname = 'replace_cart_atomic';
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

> **Human Approval Requirement:** `place_order` cannot independently approve an order. The user must explicitly approve the order preview inside Twiggy Genie's web UI (`POST /api/orders/approve`) before calling `place_order`; unapproved confirmations are rejected atomically by PostgreSQL with `USER_APPROVAL_REQUIRED`.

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

`npm run eval:live` is an opt-in provider-quality check and requires a server-only `GEMINI_API_KEY`; it is deliberately not executed in CI. Do not place credentials in source control or test reports.

## Automated Test Tooling

```bash
npm run test:unit  # Vitest: deterministic conversation guards and safety rules
npm run test:mcp   # Node test: MCP protocol, security, schema and concurrency regressions
npm run eval:mock  # 53-intent agent/MCP evaluation with no external side effects
npm run build && npm run test:e2e  # Playwright: unauthenticated desktop and mobile auth-entry smoke tests
```

The Playwright smoke test only opens the authentication screen and switches between login and sign-up views. It never submits credentials, adds to a cart, places an order, or cancels an order. CI builds before starting the app, runs Chromium for desktop and mobile emulation, and uploads the report without using repository secrets.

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

## License

Private project — not yet licensed for public redistribution.
