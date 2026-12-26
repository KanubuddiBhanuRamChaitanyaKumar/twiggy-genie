# Twiggy Genie — Final Submission Checklist

Verify each item before hitting Submit on the hackathon portal. Items marked **[DONE]** have been verified in this repo/environment; items marked **[MANUAL]** require your personal action.

## Links & Access
- **[DONE]** **GitHub Repository URL:** `https://github.com/KanubuddiBhanuRamChaitanyaKumar/twiggy-genie` (verified public, `main` branch)
- **[DONE]** **Live Production URL:** `https://twiggy-genie-six-gamma.vercel.app` (Vercel production deployment updated via Git push)
- **[DONE]** **MCP Endpoint URL:** `https://twiggy-genie-six-gamma.vercel.app/mcp` (stateless Streamable HTTP, Bearer auth required, exact 8 tools)
- **[DONE]** **Eval Token Endpoint:** `https://twiggy-genie-six-gamma.vercel.app/api/eval/token` (flat & nested profile contract supported)
- **[DONE]** Confirm no `.env`, API keys, service-role keys, JWTs, or passwords are committed to Git.

## Documentation & Submission Materials
- **[DONE]** `README.md` — overview, problem, target users, user journey, mobile/tablet/desktop experience, setup, env var names only, 8 MCP tools, safety & approval workflow, test/eval evidence, demo link.
- **[DONE]** `ARCHITECTURE.md` — system and confirmation-flow Mermaid diagrams, ownership model, simulator CAS design, migrations & trade-offs.
- **[DONE]** `SUBMISSION.md` — copy-ready content for title, tagline, description, problem, solution, audience, features, innovation, stack, architecture, impact, differentiators, limitations, and links.
- **[DONE]** `DEMO_SCRIPT.md` — 2–3 minute walkthrough with exact screens, actions, and narration.

## Engineering & Deployment Checks
- **[DONE]** Approved v0 mobile redesign integrated strictly below `768px` with tablet (`≥ 768px`) and desktop (`≥ 1024px`) preserved.
- **[DONE]** TypeScript (`npx tsc --noEmit`), ESLint, production build (`25/25` pages), unit tests (`86/86`), MCP regressions (`12/12`), deterministic mock eval (`53/53`), mobile verification (`360/375/390/430px`), and cart/preview E2E (`2/2`) passed.
- **[DONE]** Supabase migrations through `20261226000000_order_lifecycle_and_closed_guard.sql` applied and verified live (`12` RPCs including `advance_due_orders`).
- **[DONE]** Final release commit pushed to `origin/main`, GitHub Actions CI, and Vercel Ready status verified (see final consolidated report for exact commit hash & run URL).

## Remaining Manual Actions Before Submitting
- **[MANUAL]** Record your **2–3 minute demo video** following `DEMO_SCRIPT.md` and upload it (YouTube unlisted / Loom / Drive with link-viewing enabled). *Do not submit a placeholder URL.*
- **[MANUAL]** Capture and attach **final demo screenshots** of the live deployed app (Discover desktop + mobile, Menu mobile, Mobile Cart Sheet, Genie Drawer with tool trace, Checkout Preview, Orders Tracking) if required by the submission form.
- **[MANUAL]** Paste the fields from `SUBMISSION.md` into the hackathon submission form (Title, Tagline, Description, Links, Tech Stack).
- **[MANUAL]** Open the GitHub URL, Live App URL, and Demo Video URL in an **incognito window** to confirm judges can view them without login walls or permission errors.
- **[MANUAL]** *(Optional)* If judges ask for post-fix live Gemini eval metrics, re-run `npm run eval:live` once free-tier RPM quota resets (never commit `artifacts/evals/*.json` with secrets; summarize metrics in `README.md` only).
- **[MANUAL]** *(Optional)* If you want background order progression when zero users are viewing `/orders`, enable `pg_cron` in Supabase or set `CRON_SECRET` in Vercel and point a scheduler at `/api/internal/advance-orders`.
