# Twiggy Genie — 2 to 3 Minute Demo Script

> **Safety Note:** Never trigger real payment transactions or operate on real users' data. Use a dedicated demo/test account (or a local mocked Playwright run) for any order-placement or cancellation steps. Clearly disclose simulated checkout (flat `₹30` delivery fee, `₹0` tax, no payment gateway) and the simulated order lifecycle (advancing on track/list/SSE reads).

## Setup Before Recording (30 seconds, off-camera)
- Open `https://twiggy-genie-six-gamma.vercel.app` in a clean browser window.
- Sign in with a dedicated demo account configured with:
  - **Diet:** Vegetarian
  - **Allergens excluded:** Peanut
  - **Preferred city:** Bengaluru
  - **Saved addresses:** Two synthetic test addresses (e.g., one in **Bengaluru**, one in **Delhi**) so you can show saved-address switching and `DELIVERY_CITY_MISMATCH` safely.
- Have browser DevTools ready at `390 × 844` if showcasing the mobile view alongside desktop.

---

## Segment 1 — Problem & Opening (0:00 – 0:20)
- **Screen:** Login / Discover hero.
- **Action:** Show the clean Discover view (desktop and/or `390px` mobile). Note **Forgot password?** on the login screen if helpful.
- **Narration:**
  > "Ordering food with allergies or strict dietary rules shouldn't feel like gambling on hidden ingredients—and adding an AI chatbot shouldn't mean trusting it to place orders blindly. This is Twiggy Genie: a diet-aware, allergen-safe Indian food ordering platform backed by Gemini AI, an authenticated 8-tool MCP server, and database-enforced checkout approval."

## Segment 2 — Dietary Safety Profile, Saved Addresses & Discovery (0:20 – 0:50)
- **Screen:** Account tab → Explore tab → Kitchen menu.
- **Action:**
  1. Show saved profile (`Vegetarian`, `Peanut` excluded, default budget, **real name & email only** — no fake wallet/membership clutter).
  2. Show two saved delivery addresses with distinct **Selected** (lime) and **Default** badges.
  3. Switch to Explore, filter by **Bengaluru** and **Open now**, and open an open kitchen menu showing veg/egg/nonveg/Jain badges, spice level (`0–5`), allergens, prep time, and aligned `Add` controls.
- **Narration:**
  > "First, I save my restrictions once—Vegetarian and no Peanuts—plus my delivery addresses. Every kitchen shows live open/closed status across 120 restaurants and 3,000 dishes, and every dish puts diet, spice level, allergens, and prep time right up front."

## Segment 3 — AI Ordering with Twiggy Genie, MCP Tool Trace & Safety Guardrails (0:50 – 1:30)
- **Screen:** `Ask Genie` drawer (`GenieDrawer`).
- **Action:**
  1. Send: `"Find me a quick mild veg dinner in Bengaluru under ₹250."`
  2. Expand **Activity trace** to show the real MCP tool calls (`search_restaurants`, `get_menu`).
  3. Follow up with an unsafe allergen request (e.g., `"Actually add a peanut dish"` or a shellfish dish with shellfish allergy) to show deterministic pre-LLM filtering and refusal, or a cart-edit command (`"reduce to 1"` / `"remove the second item"`) using Genie's internal atomic cart-editing helpers.
  4. *(Optional)* If your selected delivery address is in Delhi while browsing Bengaluru, show that Genie distinguishes both cities and offers the **Open Account → Saved delivery addresses** shortcut instead of hallucinating an address change.
- **Narration:**
  > "When I ask Twiggy Genie for dinner, it calls the exact same authenticated 8-tool MCP server used by external AI agents. Crucially, our server strips restricted diet and allergen dishes *before* menu results ever reach Gemini—so unsafe plates are blocked by code, not just prompt wording. Genie also keeps browsing city separate from delivery address and never claims it changed an address it can't edit."

## Segment 4 — Cart Synchronization, Address Switching & Two-Step Verification (1:30 – 2:10)
- **Screen:** Menu → Cart (`390px` mobile or desktop) → Replace Cart Dialog → Two-Step Checkout.
- **Action:**
  1. Add a safe dish to the cart (`+ Add` → `- 1 +` stepper) and show the compact Cart view with transparent subtotal and **Change address**.
  2. Briefly switch to an incompatible city address (e.g., Delhi for a Bengaluru kitchen) to show the clear `DELIVERY_CITY_MISMATCH` warning blocking checkout, then switch back to the Bengaluru address — note the cart is preserved and any prior verification resets automatically.
  3. *(Optional)* Attempt to add a dish from a *different* kitchen to trigger the **Replace Cart** confirmation dialog, then click **NO**.
  4. Click **Review & verify order** → point out that **Place order is NOT visible yet** → click **Verify order** to fetch the server-generated preview (itemized bill, Haversine ETA, `10`-minute expiry, `> ₹2,000` warning if applicable) and reveal **Place order**.
- **Narration:**
  > "Cart mutations run through atomic PostgreSQL RPCs sharing a per-user advisory lock. Switching addresses preserves your cart but immediately invalidates any prior checkout preview, and incompatible cities are blocked server-side. Notice the explicit two-step checkout: Verify order fetches an expiring snapshot first—only then does Place order appear."

## Segment 5 — Simulated Placement, Live Tracking & Safe Reorder (2:10 – 2:45)
- **Screen:** Order confirmation (test account only) → Orders tab.
- **Action:**
  1. *Optional (disposable test account only):* Click **Place order** to create a simulated order (explicitly noting no real payment or kitchen dispatch occurs). Otherwise stop at the verified preview.
  2. Open **Orders** to show active orders first and past orders below, compact restaurant cards, secondary copyable order IDs, safe **Reorder**, and accurate status states (Delivered shows completed delivery rather than pending ETA; Cancelled shows no active ETA).
  3. Open tracking details to show auto-loading progress (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) and activity timeline.
- **Narration:**
  > "Once explicitly approved, PostgreSQL places the order exactly once—replaying a consumed confirmation is rejected. From there, tracking automatically advances through the simulated lifecycle while terminal orders stay locked, and Reorder safely reuses live availability and dietary checks."

## Segment 6 — Closing Statement (2:45 – 3:00)
- **Screen:** Discover or live URL/GitHub slide.
- **Narration:**
  > "Twiggy Genie combines the convenience of conversational AI with deterministic backend engineering—real safety checks, atomic confirmation gates, an authenticated 8-tool MCP server, and a crisp mobile-first experience. Live now on Vercel and open on GitHub. Thank you!"
