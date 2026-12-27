# Twiggy Genie — Hackathon Submission

## 1. Project Title
**Twiggy Genie**

## 2. Short Tagline
Diet-aware, allergen-safe AI food ordering with human-approval guarantees.

## 3. One-Line Description
A full-stack Indian food discovery and ordering platform where Gemini AI and an 8-tool MCP server assist users safely behind deterministic dietary, allergen, budget, and PostgreSQL human-approval guardrails.

## 4. Problem Statement
Ordering food online is risky and frustrating for diners with dietary restrictions (vegetarian, eggetarian, Jain) or allergies (peanut, dairy, gluten, shellfish, soy, tree nut, egg). Most platforms bury safety metadata behind promotional banners, while naive AI ordering chatbots can hallucinate dishes, leak unsafe recommendations, fall for prompt injections hidden in restaurant descriptions, or trigger unwanted order placements and cancellations without explicit user consent.

## 5. Proposed Solution
Twiggy Genie pairs a dish-first Indian food ordering experience (`120` restaurants, `3,000` dishes, `6` cities, `8` cuisines) with a server-side Gemini assistant connected through a stateless Streamable HTTP MCP server (`8` typed tools). Every safety rule—diet filtering, allergen exclusion, Jain verification, closed-restaurant blocking, single-restaurant cart integrity, `> ₹2,000` re-confirmation, and out-of-band approval for placing or cancelling orders—is enforced deterministically in both TypeScript domain services and PostgreSQL `SECURITY DEFINER` RPCs.

## 6. Target Audience
- Diners with strict dietary rules (`veg`, `eggetarian`, `jain`, `nonveg`) or food allergies.
- Budget-conscious users who want transparent pricing (`₹0` tax, flat `₹30` delivery fee) and explicit confirmation before large orders.
- Mobile-first food-delivery users on compact phones (`360px`–`430px`) as well as tablet and desktop diners.
- Developers and evaluators integrating external AI agents via an authenticated MCP endpoint (`/mcp`).

## 7. Key Features
- **Catalog & Imagery:** `120` restaurants and `3,000` dishes across `6` cities and `8` cuisines with `47/47` dish images and `120/120` unique cuisine-verified restaurant photographs.
- **Safety Profile & Addresses:** Saved diet, allergens, default budget, preferred city, and delivery addresses via Supabase Auth.
- **Responsive Mobile + Desktop Experience:** Approved Swiggy-inspired mobile layout (`< 768px`) with compact kitchen/dish rows, frosted bottom navigation, sticky cart bar, and a full-height `MobileCartSheet` wired directly to real cart state and checkout preview, while preserving the full tablet (`≥ 768px`) and desktop (`≥ 1024px`) UI.
- **Optimistic Cart & Atomic Switching:** FIFO optimistic queue with rollback and atomic cross-restaurant replacement (`replace_cart_atomic`).
- **Checkout, ETA & Orders:** Prep time + Haversine distance travel time + 5-minute handoff buffer, server-side closed-restaurant blocking in both `previewOrder` and `placeOrder`, expiring confirmation snapshots (`10` min), automatic order lifecycle simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) with optimistic compare-and-swap concurrency protection, SSE tracking updates, clear loading/error/empty states, and approval-gated cancellation.
- **Twiggy Genie AI Drawer:** Multi-turn conversation with Gemini, SSE streaming + collapsible tool trace, ambiguity clarification, variant/ordinal guards, Hinglish hints, browser voice input/output with text fallback, isolated preference memory, and shared group orders.
- **Authenticated 8-Tool MCP Server (`/mcp`):** Stateless Streamable HTTP with independent Bearer JWT auth, Zod input/output schemas, and flat `POST /api/eval/token` provisioning for automated evaluators.

## 8. AI & Technical Innovation
- **Pre-LLM Deterministic Filtering:** `get_menu` and `compactToolResultForModel` strip dishes that violate the authenticated user's saved diet or allergen exclusions **before** menu data ever reaches Gemini.
- **Prompt-Injection Defense:** Restaurant descriptions are wrapped as `descriptionUntrusted: { content, trusted: false }`, and the AI loop cannot self-approve or execute `place_order` or `cancel_order` automatically.
- **Database-Enforced Human Approval:** Both `place_order_atomic` and `cancel_order_with_approval_atomic` require single-use, short-lived, owner-bound approvals created out-of-band by authenticated REST endpoints (`/api/orders/approve`, `/api/orders/[orderId]/cancel/approve`).
- **Concurrency-Safe Lifecycle Simulator:** Uses optimistic compare-and-swap claims on `(id, status, updated_at)` before calling `advance_order_status_atomic`, plus an `advance_due_orders()` SQL RPC (`FOR UPDATE SKIP LOCKED`), preventing duplicate transitions under concurrent polls.

## 9. Technology Stack
- **Frontend:** Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3`, `lucide-react`
- **Backend & Database:** Supabase (Auth, PostgreSQL, RLS, `SECURITY DEFINER` RPCs)
- **AI & Protocol:** Google Gemini API (server-only, default `gemini-3.5-flash-lite`), `@modelcontextprotocol/sdk` `1.32.3`, `zod` `4`
- **Testing & Hosting:** Vitest, Node test runner, Playwright, GitHub Actions, Vercel

## 10. Architecture Explanation
The Next.js App Router serves both the responsive React UI and backend API routes (`/api/*`), alongside a stateless Streamable HTTP MCP endpoint (`/mcp`) excluded from cookie proxy middleware. Both the internal Gemini ordering agent (via in-memory transport) and external MCP clients execute the exact same 8 typed tools backed by shared domain services (`src/lib/domain/*`) and atomic PostgreSQL RPCs (`supabase/migrations/`). Every mutating action is validated against the authenticated user's profile, restaurant open status, current dish price, and single-use approval token. Full Mermaid diagrams are available in `ARCHITECTURE.md`.

## 11. Real-World Impact
- Reduces accidental allergen and dietary-restriction mistakes during both manual browsing and AI-assisted ordering.
- Eliminates silent, unauthorized AI actions (unexpected orders, cancellations, or cart wipes) through cryptographic/DB-enforced confirmation flows.
- Gives Indian diners a fast, clear mobile ordering experience with full dietary/allergen visibility directly on every dish card.

## 12. What Makes Twiggy Genie Different
Unlike wrapper chatbots that rely on system-prompt wording alone, Twiggy Genie enforces safety **deterministically at four layers**: MCP query filtering, pre-LLM compaction, TypeScript domain services, and atomic PostgreSQL RPCs with `SECURITY DEFINER` + advisory/row locks. External AI agents and the built-in web UI share the exact same authenticated 8-tool MCP contract.

## 13. Current Limitations & Honest Scope
- Live evaluation (`npm run eval:live`, simulated backend state) on `gemini-3.5-flash-lite`: historical `40`-intent run scored `23/40` (`23/27` completed, `13` rate-limited, `4` phrasing misses, `0` violations, `0` unauthorized); post-fix targeted re-runs scored `3/4` on previously failed intents and `12/13` on previously rate-limited intents (`15/17` combined, `0` rate limits, `0` violations, `0` unauthorized). A single fresh 40-intent run was deferred to conserve quota.
- Deterministic mock evaluation (`53/53` passed) validates the real agent loop and safety guards with a local adapter—not a live LLM.
- No real payment gateway or real restaurant dispatch is connected; checkout uses flat `₹30` delivery fee and `₹0` tax with an expiring preview/approval order flow.
- Background order lifecycle advancement with zero active viewers is optional: `pg_cron` is not enabled on the current Supabase free-tier instance and `CRON_SECRET` is unset, so orders advance automatically on track/list/SSE reads.
- Live weather lookup in `/api/suggestions/context` is disabled by default unless `ENABLE_WEATHER_LOOKUP=true`.
- At exactly `768px` tablet width, the pre-existing `AppHeader` slightly clips the right edge of the `Sign out` button.

## 14. GitHub Repository Link
https://github.com/KanubuddiBhanuRamChaitanyaKumar/twiggy-genie

## 15. Live Application Link
https://twiggy-genie-six-gamma.vercel.app
