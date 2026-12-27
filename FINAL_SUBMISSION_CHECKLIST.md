# Twiggy Genie — Final Submission Checklist & 20-Minute Walkthrough Guide

**Competition:** India AI Open Round 2 — AI Engineer Track  
**Submission Deadline:** December 27, 2026, 11:59 PM IST  
**Keep Live Through:** January 31, 2027  
**Release Track:** Final functional commit `2c5e221a2986596f69e75b0e8b7ced02b0aea86e` (GitHub Actions CI `52127613639` — `completed/success`)

Items marked **[DONE]** are verified from repository code, migrations, Git history, CI, or recorded live probes. Items marked **[PARTIAL / CAVEAT]** carry an explicit honest limitation. Items marked **[MANUAL]** require your personal action before submitting.

---

## 1. Links, Access & Repository Hygiene
- **[DONE]** **GitHub Repository:** `https://github.com/KanubuddiBhanuRamChaitanyaKumar/twiggy-genie` (public, `main` branch)
- **[DONE]** **Live Production URL:** `https://twiggy-genie-six-gamma.vercel.app`
- **[DONE]** **MCP Endpoint:** `https://twiggy-genie-six-gamma.vercel.app/mcp` (stateless Streamable HTTP, Bearer auth, `403 UNTRUSTED_ORIGIN`, exact 8 tools)
- **[DONE]** **Eval Token Endpoint:** `https://twiggy-genie-six-gamma.vercel.app/api/eval/token` (flat & nested profile, rate-limited)
- **[DONE]** **Reviewer Access:** Public self-signup (`POST /api/auth/signup`) + automated synthetic identity provisioning (`POST /api/eval/token`); zero personal credentials exposed.
- **[DONE]** **Clean Documentation & Secret Hygiene:** No `.env`, API keys, service-role keys, JWTs, SMTP passwords, or PII committed.
- **[PARTIAL / CAVEAT]** **External MCP Checkout Interoperability:** `place_order` requires out-of-band authenticated `POST /api/orders/approve`. Whether the organizer's evaluator executes that REST call is undocumented/unresolved; security checks are preserved and never weakened.
- **[DONE]** **Live Migration `20261227020000` & Smoke (`cbee04b`):** Applied & verified on `fzmzwizallptastezyvl` (`carts_status_check` `'active'|'checked_out'|'abandoned'`, `limits_30_120=true`, `service_role`-only, `legacy_converted_count=0`). Live synthetic MCP smoke passed (`eval/token 200`, `initialize 200`, exact `8` tools, `search_restaurants 200`, `get_menu 200`, empty `view_cart 200`, `add_to_cart 200`, cleanup `200`).
- **[PARTIAL / CAVEAT]** **Vercel Dashboard SHA Badge:** Browser session not signed in (`vercel.com/login`); Deployment ID / commit-SHA badge in the Vercel UI was not directly inspected. Verify manually before submitting.

## 2. Synchronized Documentation & Packaging
- **[DONE]** `README.md` — aligned with latest functional release, exact 8 MCP tool schemas, **11 migrations** / 14 RPCs, security/address/recovery/performance updates, separate Gemini eval tables, honest limitations.
- **[DONE]** `ARCHITECTURE.md` — Mermaid diagrams (system, checkout confirmation, AMR password recovery), 14 RPCs, trust boundaries, trade-offs.
- **[DONE]** `SUBMISSION.md` — copy-paste 3-line description (≤ 600 chars), all form sections, AI usage disclosure, honest scope.
- **[DONE]** `DEMO_SCRIPT.md` — 2–3 minute demo flow updated for saved address selection, city mismatch, two-step Verify → Place, and safe reorder.
- **[DONE]** `.env.example` — placeholders only, includes `NEXT_PUBLIC_SITE_URL`, `MCP_ALLOWED_ORIGINS`, `CRON_SECRET`, and `ORDER_STAGE_*_SECONDS`.
- **[DONE]** `FINAL_SUBMISSION_CHECKLIST.md` — this checklist, reconciled historical findings, and 20-minute walkthrough guide.

## 3. Reconciled Historical Judging Findings

| Historical Concern | Current Status | Evidence / Note |
| --- | --- | --- |
| Incomplete base schema / RLS / grants / RPC migration docs | **Resolved with evidence** | **11** ordered migrations in `supabase/migrations/` & 14 live RPCs documented in `README.md` / `ARCHITECTURE.md`. *(Draft `'converted'` in baseline file superseded by `20261227010000` and aligned by `20261227020000`.)* |
| Outdated README & ARCHITECTURE | **Resolved with evidence** | Synchronized to latest `main` branch release (incl. differential defect & budget-parser hotfixes) and all security/UX/auth/perf changes. |
| Missing or outdated submission kit | **Resolved with evidence** | `SUBMISSION.md`, `DEMO_SCRIPT.md`, and this checklist/walkthrough guide synchronized. |
| Empty-cart MCP behavior | **Resolved with evidence** | `view_cart` in `src/lib/mcp/server.ts` returns empty cart on `ACTIVE_CART_NOT_FOUND` only (verified live on prod). |
| Order lifecycle advancement & scheduler limitations | **Genuine remaining limitation** | Simulator advances on track/list/SSE via CAS + `advance_due_orders()` SQL RPC live; `pg_cron` not enabled on free-tier DB and `CRON_SECRET` unset. |
| Evaluation-token rate limits | **Resolved with evidence** | Persistent `eval_token_rate_limits` (**30/min per IP hash, 120/hr globally**) via `consume_eval_token_rate_limit` (`20261227020000`, verified live on `fzmzwizallptastezyvl`). |
| Historical Gemini eval failures & rate limits | **Partially resolved** | Historical `23/40` (`13` RL); reruns `3/4`, `12/13`, `2/2`; partial unified run `genie-live-eval-final-a470f17.json` (`40` req / `8` att / `7` comp / `5` pass / `2` fail / `1` RL / `32` skip / `0` unauth); post-fix `genie-live-eval-postfix-d01-d05.json` (`dataset-01` pass, `dataset-05` `0` veg Paneer Biryani in Pune). Not combined into a fresh `40/40`. |
| Group ordering participant flow | **Implemented; manual two-user flow confirmed** | Visible `Start group order` buttons in Menu/Cart (`2c5e221`), restaurant preselection, `/group/[groupId]?code=...` participant page, owner-only submission, `5/5` isolation tests. No automated live E2E or history view. |
| Live Open-Meteo weather lookup | **Enabled & endpoint-verified** | Enabled in production (`ENABLE_WEATHER_LOOKUP=true`, 5m cache); Bengaluru endpoint verified `weather.available=true`; weather-specific recommendation behavior not independently tested. |
| External MCP approval trust boundaries | **Genuine remaining limitation** | Dual-auth (`cookie` or `Bearer JWT`) proves authenticated consent, not cryptographic physical human presence (explicitly documented). |
| Stale approval after cart modifications | **Resolved with evidence** | `20261227000000` adds `update_cart_item_atomic` / `remove_from_cart_atomic`, canonical snapshot validation, shared advisory lock, sibling expiry; fail-closed TS services. |
| Checkout concurrency & duplicate-order risks | **Resolved with evidence** *(live Postgres race suite absent)* | Advisory locks + single-use `consumed_at` + live prod checkout & `CONFIRMATION_ALREADY_USED` replay rejection verified on `8bfcac5`. No local Postgres instance for multi-session race suite. |
| Reviewer access instructions | **Resolved with evidence** | Self-signup + `POST /api/eval/token` documented in `README.md`. |
| Mobile responsiveness | **Resolved with evidence** *(minor `768px` note)* | Approved `< 768px` redesign verified at `360/375/390/430px` + Orders/Cart/Account/Verify→Place. Minor pre-existing `Sign out` clip at exactly `768px`. |
| Authenticated production verification | **Resolved with evidence** | Synthetic prod checkout + replay rejection (`8bfcac5`), MCP auth/Origin/empty-cart (`b44ca50`), Genie address grounding (`a5f70b5`), all cleaned up. |
| Incomplete or outdated screenshots | **Genuine remaining limitation** | No demo screenshots/video stored in repo; capture manually before submission. |
| Optional env var documentation | **Resolved with evidence** | `.env.example` & `README.md` include `NEXT_PUBLIC_SITE_URL`, `ENABLE_WEATHER_LOOKUP`, `MCP_ALLOWED_ORIGINS`, `CRON_SECRET`, and `ORDER_STAGE_*_SECONDS`. |
| Password recovery end-to-end delivery | **Implemented but not independently live-verified** | `05e6583` live (`amr` recovery check, Brevo SMTP & redirect URLs configured); real inbox email delivery awaits manual verification. |

## 4. Remaining Manual Actions Before Submitting
- **[MANUAL]** Record your **2–3 minute demo video** following `DEMO_SCRIPT.md` and upload it (YouTube unlisted / Loom / Drive with link-viewing enabled). *Never submit a placeholder URL.*
- **[MANUAL]** Capture and attach **final screenshots** of the live app if requested by the form (Discover desktop & mobile, Menu mobile, Cart & Verify → Place, Genie Drawer with tool trace, Orders Tracking, Account saved addresses).
- **[MANUAL]** Test **Forgot password?** once with your own inbox to confirm Brevo SMTP delivers the email and completes reset via `/reset-password`.
- **[MANUAL]** Confirm the active **Vercel Production deployment** badge shows the latest functional/docs commit in your signed-in Vercel dashboard.
- **[MANUAL]** Open GitHub, Live App, and Demo Video URLs in an **incognito window** to verify zero unexpected permission walls.
- **[MANUAL]** Copy fields from `SUBMISSION.md` into the hackathon submission form (use the 3-line description ≤ 600 chars) and submit manually before **Dec 27, 2026, 11:59 PM IST**. Keep deployment live through **Jan 31, 2027**.
- **[MANUAL — Optional]** Enable `pg_cron` or set `CRON_SECRET` if you want autonomous background order progression with zero active viewers.

---

## 5. 20-Minute Technical Walkthrough Guide (AI Interview Prep)

Use these concise code-grounded talking points during the 50% technical walkthrough:

1. **Architecture & Shared MCP Contract (3 min):** Explain how both external MCP clients (`src/app/mcp/route.ts`) and internal Gemini (`src/lib/ai/gemini-agent.ts` via in-memory transport) hit the exact same 8 registered tools in `src/lib/mcp/server.ts`, backed by Zod schemas (`src/lib/validation/schemas.ts`, `src/lib/mcp/output-schemas.ts`), domain services (`src/lib/domain/*`), and 14 PostgreSQL RPCs.
2. **Allergen & Diet Safety Pipeline (3 min):** Show the 4 enforcement layers: `get_menu` merging saved profile strictness (`src/lib/mcp/server.ts`), `compactToolResultForModel` stripping unsafe rows **before** Gemini sees them (`src/lib/ai/gemini-agent.ts`), domain checks (`src/lib/domain/safety.service.ts`), and SQL checks inside `add_to_cart_atomic`, `replace_cart_atomic`, and `place_order_atomic`.
3. **Prompt-Injection & Address Grounding (2 min):** Show `markExternalContentAsUntrusted` wrapping restaurant descriptions as `{ content, trusted: false }`, `APPROVAL_GATED_TOOLS` blocking auto-execution of `place_order` / `cancel_order`, and the 4-city separation (browsing, preferred, restaurant, selected delivery address) + stale-ID no-fallback guard (`src/lib/address-selection.ts`, `src/lib/ai/gemini-agent.ts`).
4. **Checkout Confirmation, Concurrency & Replay Protection (4 min):** Walk through `previewOrder` → `approveOrderConfirmation` (`src/lib/domain/approval.service.ts`) → `place_order_atomic` (`supabase/migrations/20261227000000_stale_confirmation_and_city_guard.sql` + `20261227010000_fix_place_order_cart_status.sql`): shared `pg_advisory_xact_lock`, canonical `cart_items` snapshot validation, `DELIVERY_CITY_MISMATCH`, sibling expiry, single-use `consumed_at`, live `checked_out` fix, and honest trust boundary (authenticated consent ≠ WebAuthn hardware presence).
5. **MCP Security & Password Recovery (2 min):** Show `403 UNTRUSTED_ORIGIN` without wildcard CORS (`src/app/mcp/route.ts`), empty `view_cart` handling (`src/lib/mcp/server.ts`), and `hasFreshRecoveryAmr` (`src/lib/auth/recovery.ts`) verifying signed `amr` (`method === "recovery"`) bound to `user.id` within 600s.
6. **Order Lifecycle Simulator & Performance (2 min):** Walk through `src/lib/domain/order-simulator.service.ts` (CAS claim on `(id, status, updated_at)` + `advance_due_orders()` SQL + terminal skip) and `1e2b711` RTT reductions (`knownOrder` reuse, parallel reads, `trackingInFlightOrderIdRef`). Be upfront that `pg_cron` / `CRON_SECRET` are optional and not currently enabled.
7. **Evaluation Evidence & Honest Limitations (2 min):** Distinguish unit tests, MCP regressions (`12/12`), deterministic mock eval (`53/53`, NOT a live LLM), historical live baseline (`23/40`, `13` rate-limited), and targeted post-fix reruns (`3/4`, `12/13`, `2/2` on `dataset-33`/`dataset-40` — all `0` violations / `0` unauthorized, simulated backend state).
8. **Q&A / Live Demo Buffer (2 min):** Keep `https://twiggy-genie-six-gamma.vercel.app` and `src/lib/mcp/server.ts` open; clearly separate simulated commerce from real payment/dispatch and state what hasn't been live-verified (Brevo inbox delivery, multi-session Postgres race suite, Vercel dashboard SHA badge).
