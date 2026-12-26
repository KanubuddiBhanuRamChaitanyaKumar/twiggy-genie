# Twiggy Genie — 2 to 3 Minute Demo Script

> **Safety Note:** Never trigger real payment transactions or irreversible operations on real users' data. Use a dedicated demo/test account (or a local mocked Playwright run) for any order-placement or cancellation steps. Clearly disclose simulated checkout (flat `₹30` delivery fee, `₹0` tax, no payment gateway) and the simulated order lifecycle.

## Setup Before Recording (30 seconds, off-camera)
- Open `https://twiggy-genie-six-gamma.vercel.app` (or local `npm run dev`) in a clean browser window.
- Sign in with a dedicated demo account configured with:
  - **Diet:** Vegetarian
  - **Allergens excluded:** Peanut
  - **City:** Bengaluru
  - **Saved address:** A synthetic test address in Bengaluru
- Have browser DevTools ready if demonstrating the mobile viewport (`390 × 844`), or record desktop first and switch to mobile for the cart sheet.

---

## Segment 1 — Problem & Opening (0:00 – 0:20)
- **Screen:** Discover / Homepage hero.
- **Action:** Show the clean Discover view (briefly show both desktop and `390px` mobile view if desired).
- **Narration:**
  > "Ordering food with allergies or strict dietary rules shouldn't feel like gambling on hidden ingredients—and adding an AI chatbot shouldn't mean trusting it to place orders blindly. This is Twiggy Genie: a diet-aware, allergen-safe Indian food ordering platform backed by Gemini AI, an 8-tool MCP server, and database-enforced human approval."

## Segment 2 — Dietary Safety Profile & Discovery (0:20 – 0:50)
- **Screen:** Account tab → Explore tab.
- **Action:**
  1. Show saved profile (`Vegetarian`, `Peanut` excluded, default budget, saved test address).
  2. Switch to Explore, filter by **Bengaluru** and **Open now**, and highlight the compact mobile kitchen rows (or desktop card grid) with ratings, hours, price band, and open/closed status.
  3. Open an open kitchen menu (e.g., South Indian) and point to dish cards showing veg/Jain badges, spice level (`0–5`), allergens, prep time, and aligned `Add` controls.
- **Narration:**
  > "First, I save my restrictions once—Vegetarian and no Peanuts. Every kitchen shows live open/closed status, hours, and ratings across 120 restaurants and 3,000 dishes. On the menu, every plate puts diet, spice level, allergens, and prep time right up front so you never have to guess."

## Segment 3 — AI Ordering with Twiggy Genie & Safety Guardrails (0:50 – 1:30)
- **Screen:** `Ask Genie` drawer (`GenieDrawer`).
- **Action:**
  1. Click **Ask Genie** and send: `"Find me a quick mild veg dinner in Bengaluru under ₹250."`
  2. Expand **Activity trace** to show the real MCP tool calls (`search_restaurants`, `get_menu`).
  3. Follow up with an unsafe or ambiguous request (e.g., `"Actually add a peanut dish"` or `"Make it two"` / `"Add something spicy"`).
- **Narration:**
  > "When I ask Twiggy Genie for dinner, it calls the exact same authenticated 8-tool MCP server used by external AI agents. Crucially, our server filters out restricted diet and allergen dishes *before* menu results ever reach Gemini—so unsafe plates are blocked by code, not just prompt wording. It also asks clear clarifying questions instead of guessing."

## Segment 4 — Cart Creation, Cross-Restaurant Protection & Mobile Cart Sheet (1:30 – 2:05)
- **Screen:** Menu → Mobile Cart Sheet (`390px`) → Replace Cart Dialog.
- **Action:**
  1. Add a safe dish to the cart (`+ Add` → `- 1 +` stepper).
  2. Tap **Review cart** on the sticky mobile bar above the bottom navigation to slide up the **Mobile Cart Sheet**. Show real `Your order`, `Complete your meal` add-ons from the same kitchen, and transparent `Bill details` (`₹0 tax`, flat `₹30` delivery).
  3. Briefly attempt to add a dish from a *different* restaurant to trigger the **Replace Cart** confirmation dialog, then click **NO** to prove the existing cart is preserved safely.
- **Narration:**
  > "On mobile, our Swiggy-inspired cart sheet stays wired to real production state—real quantity steppers, same-kitchen add-ons, and exact bill details with zero fake discounts. Carts enforce a single-restaurant rule atomically: trying to switch kitchens triggers an explicit confirmation dialog so you never lose your cart by accident."

## Segment 5 — Checkout Preview, Explicit Approval & Order Tracking (2:05 – 2:45)
- **Screen:** Checkout Preview → Confirm Order Dialog → Orders tab.
- **Action:**
  1. Click **Checkout** inside the cart sheet (or **Review order**) to open **Checkout preview**. Show the itemized summary, delivery address, Haversine-based ETA, flat `₹30` delivery fee, and `10`-minute expiry timer. (Mention that orders above `₹2,000` trigger an extra confirmation warning.)
  2. *Optional (test account only):* Show the **Confirm & Place Order** dialog. Only confirm if using your dedicated disposable demo/test account; otherwise stop at the confirmation dialog and note no real payment is collected.
  3. Switch to **Orders** to show the loading skeleton (briefly on refresh), accepted status, ETA tile, summary cards, delivery tracker steps (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`), and activity timeline.
- **Narration:**
  > "Neither the UI nor the AI can place an order in one click. Every checkout generates an expiring preview snapshot with distance-based ETA and transparent totals. Only after explicit out-of-band approval does PostgreSQL place the order once. From there, tracking automatically progresses through the simulated lifecycle—while cancelled and delivered orders are strictly locked."

## Segment 6 — Closing Statement (2:45 – 3:00)
- **Screen:** Back to Discover or live URL/GitHub slide.
- **Narration:**
  > "Twiggy Genie combines the convenience of conversational AI with the reliability of deterministic software engineering—real safety checks, real human approval gates, an authenticated 8-tool MCP endpoint, and a crisp mobile-first experience. Live now on Vercel and open on GitHub. Thank you!"
