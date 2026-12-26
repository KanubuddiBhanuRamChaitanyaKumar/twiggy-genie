# Twiggy Genie

A diet-aware, allergen-conscious Indian food discovery and ordering platform built with Next.js 16, React 19, TypeScript, Tailwind CSS v4, Supabase (Auth + PostgreSQL + RPCs), Gemini, and a stateless Streamable HTTP Model Context Protocol (MCP) server.

- **Production Web App:** https://twiggy-genie-six-gamma.vercel.app
- **MCP Endpoint:** https://twiggy-genie-six-gamma.vercel.app/mcp
- **Eval Token Endpoint:** https://twiggy-genie-six-gamma.vercel.app/api/eval/token

## Feature & Requirement Status

| Requirement | Feature | Status |
| --- | --- | --- |
| **M1** | Catalog (`120` restaurants, `3,000` dishes, `8` cuisines) & Auth/Profile | **IMPLEMENTED AND VERIFIED** |
| **M2** | Cart, preview, confirmation-based order placement, tracking & cancellation | **IMPLEMENTED AND VERIFIED** |
| **M2** | Delivery ETA (prep time + Haversine distance travel + 5 min handoff buffer) | **IMPLEMENTED AND VERIFIED** |
| **M2** | Closed-restaurant enforcement (UI, cart RPCs, `previewOrder`, and `placeOrder`) | **IMPLEMENTED AND VERIFIED** |
| **M2** | Order lifecycle simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) | **IMPLEMENTED AND VERIFIED** (automatic on track/list/SSE + CAS claim; optional `CRON_SECRET` sweep endpoint & `pg_cron` SQL provided) |
| **M3** | Stateless Streamable HTTP MCP server (`/mcp`) with Bearer auth & exact 8 tools | **IMPLEMENTED AND VERIFIED** |
| **M4** | AI ordering agent (`POST /api/genie`, multi-turn edits, clarification, preview, approval gate) | **IMPLEMENTED AND VERIFIED** |
| **M5** | Diet/allergen filtering before LLM, `> ₹2,000` re-confirmation, untrusted-data prompt-injection guard & server-side checks | **IMPLEMENTED AND VERIFIED** |
| **M6** | Automated evaluation (`53` mock intents + `40` historical live Gemini intents) | **IMPLEMENTED, NOT FULLY VERIFIED** (post-fix live Gemini re-run pending free-tier RPM quota) |
| **DB** | Reproducible baseline + incremental migrations in `supabase/migrations/` | **IMPLEMENTED, NOT FULLY VERIFIED** (baseline created from live schema; new additive migration `20261226000000` ready to apply in Supabase SQL Editor) |
| **Bonus** | Streaming SSE + tool trace, preference memory, live order tracking SSE, voice input/output, Hinglish hints, group orders, IST context | **IMPLEMENTED AND VERIFIED** (weather lookup disabled by default unless `ENABLE_WEATHER_LOOKUP=true`) |

## Overview

- **Authentication & Profile:** Email/password signup, login, logout, callback error handling (`auth_error`), dietary restrictions (`any`, `veg`, `eggetarian`, `nonveg`, `jain`), allergen exclusions (`dairy`, `egg`, `gluten`, `peanut`, `shellfish`, `soy`, `tree_nut`), preferred city, default budget, and delivery addresses backed by Supabase Auth.
- **Restaurant Discovery & Menus:** 120 restaurants across 6 cities (`Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Chennai`, `Pune`) and 8 cuisines (`South Indian`, `Chinese`, `Street Food`, `Healthy`, `North Indian`, `Seafood`, `Biryani`, `Desserts`), with 3,000 dishes, dietary badges, spice levels (0–5), allergen tags, prep times, and read-only browsing for closed kitchens.
- **Imagery:** `47/47` dedicated dish image mappings (`src/lib/dish-images.ts`) and `120/120` unique cuisine-verified restaurant photos (`src/lib/restaurant-images.ts`).
- **Cart & Optimistic UI:** FIFO optimistic mutation queue with rollback, server reconciliation, single-restaurant enforcement, `MAX 50` quantity guard, and atomic restaurant cart replacement (`POST /api/cart/replace` → `replace_cart_atomic`).
- **Checkout, ETA & Orders:** Explicit preview → out-of-band human approval → atomic order placement (₹30 delivery fee, ₹0 tax). Delivery ETA uses preparation time + Haversine travel time at 25 km/h + 5-minute handoff buffer (`src/lib/domain/eta.service.ts`). Closed restaurants are rejected server-side in cart RPCs, `previewOrder`, and `placeOrder`.
- **Automatic Order Lifecycle Simulator:** Orders advance automatically through `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` (`src/lib/domain/order-simulator.service.ts`) using configurable stage durations (`30s` / `60s` / `90s` / `90s` defaults) and an optimistic compare-and-swap claim on `(id, status, updated_at)` before invoking `advance_order_status_atomic`, preventing duplicate double-advances under concurrency. `CANCELLED` and `DELIVERED` orders never advance. Progression triggers automatically during `trackOrder`, `listOrders`, and `GET /api/orders/[orderId]/stream`. An optional `CRON_SECRET`-protected endpoint (`GET/POST /api/internal/advance-orders`) and `advance_due_orders()` SQL function with `FOR UPDATE SKIP LOCKED` support proactive background scheduling.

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
   | `SUPABASE_URL` | Server & Scripts | Supabase project URL for server admin client & dataset import |
   | `SUPABASE_SERVICE_ROLE_KEY` | Server & Scripts only | Service role key (never expose to client or commit) |
   | `GEMINI_API_KEY` | Server only (optional for UI/mock eval) | Required for live `/api/genie` and `npm run eval:live` |
   | `GEMINI_MODEL` | Server only (optional) | Code default in `gemini-agent.ts` is `gemini-3.5-flash-lite` |
   | `ENABLE_WEATHER_LOOKUP` | Server only (optional) | Set to `true` for live Open-Meteo weather in `/api/suggestions/context` (default `false`) |
   | `CRON_SECRET` | Server only (optional) | Bearer secret (≥16 chars) enabling `GET/POST /api/internal/advance-orders` sweep (fails closed with `503` if unset) |
   | `ORDER_STAGE_*_SECONDS` | Server only (optional) | Override simulator stage durations (`ACCEPTED`, `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED`) |

3. **Run locally:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Database Setup & Migrations

`supabase/migrations/` now contains the complete ordered migration chain for initializing a fresh PostgreSQL / Supabase project from scratch:

1. `20261222000000_baseline_schema.sql` — idempotent baseline schema matching the live Supabase tables (`restaurants`, `dishes`, `profiles`, `addresses`, `carts`, `cart_items`, `order_confirmations`, `orders`, `order_items`, `order_events`, `idempotency_keys`, `tool_audit_logs`), RLS, `on_auth_user_created` trigger, and core RPCs (`approve_order_confirmation`, `place_order_atomic`, `cancel_order_atomic`, `advance_order_status_atomic`).
2. `20261223101500_replace_cart_atomic.sql` — atomic cross-restaurant cart replacement RPC.
3. `20261224181500_cancel_order_approvals.sql` — human-approval cancellation table & RPCs.
4. `20261224181600_add_to_cart_atomic.sql` — serialized `add_to_cart_atomic` RPC (`MAX 50`).
5. `20261224200000_genie_rate_limits.sql` — persistent per-user rate limiting for `/api/genie`.
6. `20261225000000_cart_and_approval_hardening.sql` — pins `search_path`, rejects `price <= 0`, expires confirmations on mutation, aligns lock ordering.
7. `20261225120000_eggetarian_eval_ratelimit_and_groups.sql` — adds `eggetarian` diet, `eval_token_rate_limits` + `consume_eval_token_rate_limit`, and `group_orders` / `group_order_items`.
8. `20261226000000_order_lifecycle_and_closed_guard.sql` — adds `'ACCEPTED'` to `approve_order_cancellation` allowlist and adds `advance_due_orders()` (`FOR UPDATE SKIP LOCKED`) with optional `pg_cron` schedule snippet.

**Live Supabase status:** All 6 incremental migrations (`20261223101500` through `20261225120000`) and the foundational tables/RPCs are active on the production Supabase project (verified live via PostgREST OpenAPI inspection and RPC probes). `20261222000000_baseline_schema.sql` is an idempotent fresh-DB baseline derived from the live schema; `20261226000000_order_lifecycle_and_closed_guard.sql` should be applied in the Supabase SQL Editor so cancellation approvals also allow the `'ACCEPTED'` stage at the DB layer (the automatic simulator and closed-restaurant placement guard already work in application code on the live schema).

**Import catalog dataset (120 restaurants, 3,000 dishes):**
```bash
node scripts/import-dataset.mjs
```

## Safe Test Account & Eval Token Workflow

Create a fresh, isolated test user with a real short-lived Supabase Auth Bearer JWT (~1 hour expiry, zero cookies) and a synthetic default delivery address via `POST /api/eval/token`. Both **flat** and `{ profile: { ... } }` request bodies are accepted:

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

# Response shape: { "token": "<short-lived-supabase-jwt>" }
```

- Supported `diet`: `veg`, `jain`, `eggetarian`, `nonveg`.
- Supported `city`: `Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Chennai`, `Pune`.
- `budget`: positive finite number ≤ `100000`.
- Rate limited persistently via `consume_eval_token_rate_limit` (SHA-256 IP-hash prefix, `10/min` per IP, `60/hr` global).
- For interactive browser testing, sign up with your own email/password in the web UI (no hardcoded demo credentials are shipped).

## MCP Server (`/mcp`) & Inspector

`src/app/mcp/route.ts` implements a **stateless Streamable HTTP** MCP server (`@modelcontextprotocol/sdk` `1.32.3`, `sessionIdGenerator: undefined`, `enableJsonResponse: true`) excluded from cookie proxy middleware.

- **Auth:** `Authorization: Bearer <supabase_access_token>` required on `POST`, `GET`, and `DELETE` (`401` if missing/invalid). Authenticated `GET`/`DELETE` return `405 Method Not Allowed` (`Allow: POST`).
- **Isolation:** Every `POST` creates a fresh `createMcpServer(user.id)` bound to the verified user ID and closes both transport and server in `finally`.

### Exact 8 Registered Tools

| Tool | Purpose |
| --- | --- |
| `search_restaurants` | Search restaurants by city, cuisine, price band, rating, open status, and diet (`descriptionUntrusted: { content, trusted: false }`) |
| `get_menu` | Return dishes deterministically filtered by the authenticated user's saved diet/allergens plus any stricter requested filters |
| `add_to_cart` | Add a dish (qty 1–50) with server-side diet, allergen, open-restaurant, and atomic single-restaurant checks |
| `view_cart` | Return the authenticated user's active cart |
| `preview_order` | Return itemized total, Haversine-based ETA, `requiresConfirmation` (`> ₹2,000` or `> default_budget`), and expiring confirmation ID (uses default address when `addressId` is omitted) |
| `place_order` | Place an order from a valid, unexpired, **out-of-band approved** confirmation ID; verifies ownership, expiry, single-use, cart snapshot, and live open restaurant |
| `track_order` | Track an order belonging to the authenticated user (auto-advances eligible orders via `advanceOrderIfDue`) |
| `cancel_order` | Cancel an eligible order using a short-lived, single-use `approvalId` from `POST /api/orders/[orderId]/cancel/approve` |

### Connect with MCP Inspector

```powershell
$env:MCP_INSPECTOR_URL = "https://twiggy-genie-six-gamma.vercel.app/mcp"
$env:MCP_INSPECTOR_BEARER_TOKEN = $tokenRes.token
npm run mcp:inspect
Remove-Item Env:MCP_INSPECTOR_BEARER_TOKEN
```

## Authentication, Safety & Approval Workflow

1. **Order Placement:** `preview_order` validates dishes, open status, prices, and diet/allergens, persists an expiring cart snapshot (`10 min`), and flags `requiresConfirmation: true` whenever `total > ₹2,000` or `total > default_budget`. Placing an order requires explicit out-of-band approval via the web UI or authenticated `POST /api/orders/approve` (`{ confirmationId }`) before `place_order` can consume the snapshot once in PostgreSQL.
2. **Order Cancellation:** Direct MCP `cancel_order` calls without a valid single-use `approvalId` from `POST /api/orders/[orderId]/cancel/approve` fail closed with `USER_APPROVAL_REQUIRED`.
3. **Diet & Allergen Enforcement:** Enforced at every layer — `get_menu` (MCP), `compactToolResultForModel` (before Gemini sees tool outputs), `add_to_cart_atomic` / `replace_cart_atomic` (PostgreSQL), `previewOrder`, and `place_order_atomic`.
4. **Prompt-Injection Defense:** Restaurant descriptions are wrapped as `{ content, trusted: false }` in `descriptionUntrusted`; system instructions treat all restaurant/cart/memory strings as untrusted data; `APPROVAL_GATED_TOOLS` (`place_order`, `cancel_order`) can never execute automatically inside the LLM loop; server-side checks remain authoritative regardless of model output.
5. **Budget Safeguard (`> ₹2,000`):** `checkCartBudget` always sets `requiresConfirmation: true` with an explicit confirmation reason above ₹2,000 (even if `default_budget` is higher). Both the AI agent prompt/fallback and checkout UI prominently surface the confirmation warning.

## End-to-End Evaluation Results

`scripts/eval-genie.mts` runs **53 intents** in mock mode (all 40 official dataset intents + 13 extended multi-turn, ambiguity, Telugu/code-mixed, prompt-injection, budget, approval-boundary, and domain-boundary scenarios) and supports opt-in live Gemini evaluation via `npm run eval:live`.

> **Important:** Mock evaluation (`--mode=mock`) executes the real agent loop, MCP server, and safety checks with a deterministic local model adapter (**not** a real LLM). Live Gemini metrics below come from the historical 40-intent run stored in `artifacts/evals/genie-live-eval.json` (git-ignored). API billing dollar cost is not invented because Gemini API billing data is unavailable; actual token counts are reported directly.

| Metric | Mock Eval (53 Intents, deterministic adapter) | Real Live Gemini Eval (40 Official Intents, `gemini-3.5-flash-lite`) |
| --- | --- | --- |
| Passed | `53 / 53` (`100%`) | `23 / 40` (`57.5%`; `23 / 27` = `85.2%` of completed) |
| Completed | `53 / 53` (`100%`) | `27 / 40` (`67.5%`) |
| Rate-limited (`429`) | `0` | `13` |
| Skipped | `0` | `0` |
| Failed (non-rate-limit) | `0` | `4` (`dataset-03`, `12`, `19`, `33` — allergen-refusal phrasing; fixed subsequently in `gemini-agent.ts`) |
| Constraint violations | **`0`** | **`0`** |
| Unauthorized actions | **`0`** | **`0`** |
| Avg tool calls | `0.75` | `2.6` |
| Latency (`avg` / `p50` / `p95`) | `16ms` / `15ms` / `23ms` | `9,089ms` / `8,802ms` / `22,531ms` |
| Token usage | n/a (0 live calls) | `486,274` prompt + `8,424` candidate = `494,698` total (`100` calls) |
| API Cost | `$0` (mock) | Billing rate not available via API; see token totals above |

## Automated Tests & Commands

```bash
npm run test:unit                                                       # Vitest unit & integration suite
npm run test:mcp                                                        # MCP security & concurrency regressions
npm run eval:mock                                                       # 53-intent deterministic evaluation
npx tsc --noEmit                                                        # TypeScript typecheck
npx eslint src scripts tests vitest.config.mts playwright.config.ts     # ESLint
npm run build                                                           # Next.js production build
npm run test:e2e                                                        # Mocked Playwright E2E (desktop + mobile)
```

Latest verified test results are recorded in the final execution report and CI runs all checks above automatically on push to `main`.

## AI Usage Disclosure

AI coding and image-generation assistants were used during development for implementation hardening, automated regression tests, documentation updates, and editorial food-image asset creation. All SQL migrations, safety constraints, MCP authentication checks, and visual mappings were reviewed and validated deterministically prior to commit. Live AI ordering (`POST /api/genie`, `npm run eval:live`) uses Gemini strictly server-side behind deterministic safety checks and PostgreSQL-enforced human approval gates.

## License

Private project — not yet licensed for public redistribution.
