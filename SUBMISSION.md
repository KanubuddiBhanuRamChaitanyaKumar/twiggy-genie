# Twiggy Genie — Hackathon Submission

> **Release Track:** Final functional commit `2c5e221a2986596f69e75b0e8b7ced02b0aea86e` (GitHub Actions CI `52127613639` — `completed/success`)  
> **Competition:** India AI Open Round 2 — AI Engineer Track

## 1. Project Title
**Twiggy Genie**

## 2. Short Tagline
Diet-aware, allergen-conscious AI food ordering with confirmation-gated checkout.

## 3. Copy-Paste 3-Line Description (≤ 600 characters)
Twiggy Genie is a diet-aware, allergen-conscious Indian food ordering app (120 restaurants, 3,000 dishes, 6 cities) powered by Gemini AI and an authenticated 8-tool Streamable HTTP MCP server.
Key safety checks—pre-LLM diet/allergen filtering, prompt-injection mitigation, delivery-city matching, >₹2,000 re-confirmation, and single-use checkout approval—are enforced deterministically in TypeScript and PostgreSQL RPCs.
Built with Next.js 16, React 19, TypeScript, Tailwind CSS v4, and Supabase with mobile-first checkout, safe reorder, simulated tracking, and password recovery.

## 4. Problem Statement
Ordering food online is risky and frustrating for diners with dietary restrictions (vegetarian, eggetarian, Jain) or allergies (peanut, dairy, gluten, shellfish, soy, tree nut, egg). Most platforms bury safety metadata behind promotional banners, while naive AI ordering chatbots can hallucinate dishes, leak unsafe recommendations, fall for prompt injections hidden in restaurant descriptions, confuse browsing cities with delivery addresses, or trigger unwanted order placements and cancellations without explicit user consent.

## 5. Proposed Solution
Twiggy Genie pairs a dish-first Indian food ordering experience (`120` restaurants, `3,000` dishes, `6` cities, `8` cuisines) with a server-side Gemini assistant connected through a stateless Streamable HTTP MCP server (`8` typed tools). Key safety checks—diet filtering, allergen exclusion, Jain verification, closed-restaurant blocking, `DELIVERY_CITY_MISMATCH` rejection, single-restaurant cart integrity, `> ₹2,000` re-confirmation, and out-of-band approval for placing or cancelling orders—are enforced deterministically in both TypeScript domain services and PostgreSQL `SECURITY DEFINER` RPCs.

## 6. Target Audience
- Diners with strict dietary rules (`veg`, `eggetarian`, `jain`, `nonveg`) or food allergies.
- Budget-conscious users who want transparent pricing (`₹0` tax, flat `₹30` delivery fee) and explicit confirmation before large orders.
- Mobile-first food-delivery users on compact phones (`360px`–`430px`) as well as tablet and desktop diners.
- Developers and evaluators integrating external AI agents via an authenticated MCP endpoint (`/mcp`).

## 7. Key Features
- **Catalog & Imagery:** `120` restaurants and `3,000` dishes across `6` cities and `8` cuisines with `47/47` dish images and `120/120` unique cuisine-verified restaurant photographs.
- **Safety Profile, Password Recovery & Saved Addresses:** Saved diet, allergens, default budget, preferred city, and multiple delivery addresses with per-user persisted selection (`Selected` vs `Default`, preview invalidation on switch, no silent fallback). Secure Forgot Password flow uses official Supabase Auth `resetPasswordForEmail()` and signed `amr` (`method === "recovery"`) freshness verification.
- **Responsive Mobile + Desktop Experience:** Approved Swiggy-inspired mobile layout (`< 768px`), redesigned active/past Orders with safe Reorder and accurate Delivered/Cancelled states, compact Cart, structured Account view, and explicit two-step checkout (`Cart → Review & verify → Verify order → Place order`), while preserving tablet (`≥ 768px`) and desktop (`≥ 1024px`) layouts.
- **Atomic Cart & Checkout Hardening:** FIFO optimistic queue with rollback; atomic RPCs (`add_to_cart_atomic`, `replace_cart_atomic`, `update_cart_item_atomic`, `remove_from_cart_atomic`) sharing a per-user advisory lock; canonical cart snapshot validation, `DELIVERY_CITY_MISMATCH` check, and replay protection inside `place_order_atomic`.
- **Order Lifecycle & Tracking:** Prep time + Haversine travel time + 5-minute buffer ETA, closed-restaurant blocking, expiring confirmation snapshots (`10` min), simulated lifecycle (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) with CAS concurrency protection, SSE tracking updates, parallelized tracking reads, and approval-gated cancellation.
- **Twiggy Genie AI Drawer:** Multi-turn Gemini ordering, SSE streaming + visible tool trace, ambiguity clarification, strict 4-city separation (browsing, preferred, restaurant, delivery address), Account shortcut for address mismatches, duplicate `add_to_cart` guard, Hinglish hints, browser voice input/output, preference memory, and shared group orders.
- **Authenticated 8-Tool MCP Server (`/mcp`):** Stateless Streamable HTTP with Bearer JWT auth, browser `Origin` validation (`403 UNTRUSTED_ORIGIN`), graceful empty `view_cart`, Zod input/output schemas, and rate-limited `POST /api/eval/token`.

## 8. AI & Technical Innovation
- **Pre-LLM Deterministic Filtering:** `get_menu` and `compactToolResultForModel` strip dishes that violate the authenticated user's saved diet or allergen exclusions **before** menu data ever reaches Gemini.
- **Prompt-Injection Defense:** Restaurant descriptions are wrapped as `descriptionUntrusted: { content, trusted: false }`, and `place_order` / `cancel_order` cannot auto-execute inside the AI loop.
- **Database-Enforced Approval & Replay Protection:** `place_order_atomic` and `cancel_order_with_approval_atomic` require single-use, short-lived, owner-bound approvals created out-of-band by authenticated REST endpoints (`/api/orders/approve`, `/api/orders/[orderId]/cancel/approve`) and validated under `pg_advisory_xact_lock`.
- **Cryptographic Recovery Verification:** Password updates require a verified Supabase access token with a fresh signed `amr` entry (`method === "recovery"`, bound to `user.id`, ≤600s) rather than a caller-controlled boolean cookie.

## 9. Technology Stack
- **Frontend:** Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3`, `lucide-react`
- **Backend & Database:** Supabase (Auth, PostgreSQL, RLS, `14` RPCs)
- **AI & Protocol:** Google Gemini API (server-only, default `gemini-3.5-flash-lite`), `@modelcontextprotocol/sdk` `1.32.3`, `zod` `4`
- **Testing & Hosting:** Vitest, Node test runner, Playwright, GitHub Actions, Vercel

## 10. Architecture Explanation
The Next.js App Router serves both the responsive React UI and backend API routes (`/api/*`), alongside a stateless Streamable HTTP MCP endpoint (`/mcp`) excluded from cookie proxy middleware. Both the internal Gemini ordering agent (in-memory transport) and external MCP clients execute the exact same 8 typed tools backed by shared domain services (`src/lib/domain/*`) and atomic PostgreSQL RPCs (`supabase/migrations/`). Full Mermaid diagrams and all 14 RPCs are documented in `ARCHITECTURE.md`.

## 11. Real-World Impact
- Reduces accidental allergen and dietary-restriction mistakes during both manual browsing and AI-assisted ordering.
- Eliminates silent, unauthorized AI actions (unexpected orders, cancellations, city mismatches, or cart wipes) through deterministic validation and confirmation gates.
- Gives Indian diners a fast, clear mobile ordering experience with dietary/allergen visibility directly on every dish card.

## 12. What Makes Twiggy Genie Different
Unlike wrapper chatbots that rely on system-prompt wording alone, Twiggy Genie enforces safety **deterministically at four layers**: MCP query filtering, pre-LLM compaction, TypeScript domain services, and atomic PostgreSQL RPCs with `SECURITY DEFINER` + advisory locks. External AI agents and the built-in web UI share the exact same authenticated 8-tool MCP contract.

## 13. Current Limitations & Honest Scope
- **External MCP checkout interoperability:** `place_order` requires out-of-band approval via authenticated `POST /api/orders/approve`; whether the organizer's automated harness executes that separate REST approval step is undocumented/unresolved. Security checks are intentionally preserved.
- **Group ordering:** Visible **`Start group order`** buttons in Menu and Cart open `GenieDrawer` with the restaurant pre-selected, generating browser participant links (`/group/<id>?code=...`) with owner/participant roles, participant contributions, and owner-only submission. Manual live two-user flow was confirmed by the project owner (`5/5` unit/isolation tests); no automated live E2E test or group-order history view exists.
- **Simulated commerce only:** No real payment gateway or restaurant dispatch (flat `₹30` delivery fee, `₹0` tax). A live synthetic production order was placed and replay-rejected on `8bfcac5` (`f1d76dc1-3464-44f3-9508-17b5544b62d1`, cleaned up afterward). Orders `> ₹2,000` require additional UI confirmation (plus Genie's `enforceHighValueConfirmationReply()`), backed by the same single-use `order_confirmations` gate — **no separate backend approval token exists**.
- **Live Gemini evaluations (simulated backend state, `gemini-3.5-flash-lite`):** Separate runs — historical baseline `23/40` (`23/27` completed, `13` rate-limited, `4` phrasing misses); post-fix targeted reruns `3/4`, `12/13`, and `2/2` (`d33`/`d40`); partial unified run on `a470f17` (`genie-live-eval-final-a470f17.json`: `40` requested, `8` attempted, `7` completed, `5` passed, `2` failed [`dataset-01`, `dataset-05`], `1` rate-limited, `32` skipped, `0` unauthorized); post-fix rerun (`genie-live-eval-postfix-d01-d05.json`: `dataset-01` passed, `dataset-05` has `0` veg Paneer Biryani in Pune dataset). Never combined into a fabricated fresh `40/40` result.
- **Approval trust boundary:** Dual-auth approval (`cookie` or `Bearer JWT`) proves authenticated consent bound to Supabase identity and server state — not cryptographic proof of physical human presence (no WebAuthn/OTP/CAPTCHA).
- **Order lifecycle scheduling:** `pg_cron` is not enabled on the current Supabase free-tier DB and `CRON_SECRET` is unset, so orders advance automatically on track/list/SSE reads rather than an autonomous background cron.
- **Password recovery delivery:** Brevo SMTP (`smtp-relay.brevo.com:587`) and redirect URLs are configured, but live inbox delivery and full end-to-end reset completion have not been manually verified.
- **Weather & minor UI/tooling notes:** Live Open-Meteo weather lookup is enabled in production (`ENABLE_WEATHER_LOOKUP=true`, 5m per-city cache; Bengaluru endpoint verified `weather.available=true`; weather-specific recommendation behavior not independently tested). At exactly `768px` tablet width, `AppHeader` slightly clips `Sign out`. Vercel Dashboard commit-SHA badge was not directly inspected due to expired session.

## 14. AI Usage Disclosure
AI coding and image-generation assistants were used during development for implementation hardening, automated tests, documentation drafting, and editorial food-image asset creation. All SQL migrations, safety constraints, MCP authentication checks, and UI/image mappings were verified deterministically prior to release.

## 15. Links
- **Live Application:** https://twiggy-genie-six-gamma.vercel.app
- **MCP Endpoint:** https://twiggy-genie-six-gamma.vercel.app/mcp
- **GitHub Repository:** https://github.com/KanubuddiBhanuRamChaitanyaKumar/twiggy-genie
