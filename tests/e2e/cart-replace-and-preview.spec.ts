import { expect, test, type Page } from "@playwright/test";

const USER = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "qa@twiggy-genie.test",
};

const RESTAURANTS = [
  {
    id: "R001",
    name: "Chaat Hub 1",
    city: "Bengaluru",
    cuisine: "South Indian",
    description: "Crispy dosas and warm filter coffee.",
    rating: 4.7,
    is_open: true,
    price_band: 2,
    open_hours: "09:00-22:30",
    latitude: 12.9716,
    longitude: 77.5946,
  },
  {
    id: "R002",
    name: "Royal Point 3",
    city: "Bengaluru",
    cuisine: "Chinese",
    description: "Hot wok noodles and chilli paneer.",
    rating: 4.5,
    is_open: true,
    price_band: 2,
    open_hours: "11:00-23:00",
    latitude: 12.98,
    longitude: 77.6,
  },
];

const MENUS = {
  R001: [
    {
      id: "D0001",
      restaurant_id: "R001",
      name: "Masala Dosa",
      veg_type: "veg",
      jain_friendly: false,
      spice_level: 2,
      allergens: [],
      price: 180,
      prep_minutes: 15,
      rating: 4.7,
    },
  ],
  R002: [
    {
      id: "D0002",
      restaurant_id: "R002",
      name: "Veg Hakka Noodles",
      veg_type: "veg",
      jain_friendly: false,
      spice_level: 2,
      allergens: ["gluten"],
      price: 220,
      prep_minutes: 20,
      rating: 4.5,
    },
  ],
} as const;

const ADDRESSES = [
  {
    id: "00000000-0000-4000-8000-000000000011",
    label: "Home",
    address_line: "42 MG Road",
    city: "Bengaluru",
    state: "Karnataka",
    postal_code: "560001",
    latitude: 12.9716,
    longitude: 77.5946,
    is_default: true,
  },
  {
    id: "00000000-0000-4000-8000-000000000012",
    label: "Office",
    address_line: "100 Indiranagar Main",
    city: "Bengaluru",
    state: "Karnataka",
    postal_code: "560038",
    latitude: 12.9784,
    longitude: 77.6408,
    is_default: false,
  },
];

type CartItemMock = {
  dish_id: string;
  quantity: number;
  unit_price: number;
  name: string;
  veg_type: string;
  allergens: string[];
  line_total: number;
};

type CartMock = {
  cartId: string;
  restaurantId: string;
  restaurantName: string;
  items: CartItemMock[];
  itemCount: number;
  subtotal: number;
};

function makeCart(
  restaurant: (typeof RESTAURANTS)[number],
  dish: {
    id: string;
    name: string;
    price: number;
    veg_type: string;
    allergens: readonly string[];
  },
  quantity: number
): CartMock {
  return {
    cartId: "00000000-0000-4000-8000-000000000099",
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    items: [
      {
        dish_id: dish.id,
        quantity,
        unit_price: dish.price,
        name: dish.name,
        veg_type: dish.veg_type,
        allergens: [...dish.allergens],
        line_total: dish.price * quantity,
      },
    ],
    itemCount: quantity,
    subtotal: dish.price * quantity,
  };
}

function getCartNavButton(page: Page, isMobile: boolean) {
  const navName = isMobile ? "Mobile navigation" : "Main navigation";
  return page
    .getByRole("navigation", { name: navName })
    .getByRole("button", { name: /Cart/i });
}

function getExploreNavButton(page: Page, isMobile: boolean) {
  const navName = isMobile ? "Mobile navigation" : "Main navigation";
  return page
    .getByRole("navigation", { name: navName })
    .getByRole("button", { name: /Explore/i });
}

async function expectCartBadgeCount(
  page: Page,
  isMobile: boolean,
  count: number
) {
  const button = getCartNavButton(page, isMobile);
  if (isMobile) {
    const label =
      count === 1 ? `Cart, 1 item` : `Cart, ${count} items`;
    await expect(button).toHaveAttribute("aria-label", label);
    await expect(button).toContainText(String(count));
  } else {
    await expect(button).toContainText(`Cart (${count})`);
  }
}

async function setupMockApi(page: Page) {
  const state: {
    cart: CartMock | null;
    replaceCalls: number;
    failNextReplace: boolean;
    previewCalls: number;
  } = {
    cart: makeCart(RESTAURANTS[0], MENUS.R001[0], 1),
    replaceCalls: 0,
    failNextReplace: false,
    previewCalls: 0,
  };

  await page.route("**/api/auth/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ authenticated: true, user: USER }),
    });
  });

  await page.route("**/api/profile", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        profile: {
          diet: "any",
          allergens: [],
          default_budget: 2000,
          preferred_city: "Bengaluru",
        },
      }),
    });
  });

  await page.route("**/api/addresses", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ addresses: ADDRESSES }),
    });
  });

  await page.route("**/api/orders", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ orders: [] }),
    });
  });

  await page.route("**/api/restaurants?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        restaurants: RESTAURANTS,
        pagination: { total: RESTAURANTS.length },
      }),
    });
  });

  await page.route("**/api/restaurants", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        restaurants: RESTAURANTS,
        pagination: { total: RESTAURANTS.length },
      }),
    });
  });

  await page.route("**/api/restaurants/*/menu**", async (route) => {
    const match = route.request().url().match(/\/restaurants\/([^/?]+)\/menu/);
    const restId = (match?.[1] ?? "R001") as keyof typeof MENUS;
    const restaurant =
      RESTAURANTS.find((r) => r.id === restId) ?? RESTAURANTS[0];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        restaurant,
        dishes: [...(MENUS[restId] ?? [])],
      }),
    });
  });

  await page.route("**/api/cart/replace", async (route) => {
    state.replaceCalls += 1;
    if (state.failNextReplace) {
      state.failNextReplace = false;
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: "CART_REPLACE_FAILED",
        }),
      });
      return;
    }

    const body = route.request().postDataJSON() as {
      dishId: string;
      quantity: number;
    };
    state.cart = makeCart(RESTAURANTS[1], MENUS.R002[0], body.quantity || 1);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, cart: state.cart }),
    });
  });

  await page.route("**/api/cart", async (route) => {
    const method = route.request().method();
    if (method === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ cart: state.cart }),
      });
      return;
    }

    if (method === "PATCH") {
      const body = route.request().postDataJSON() as {
        dishId: string;
        quantity: number;
      };
      if (state.cart) {
        const item = state.cart.items.find((i) => i.dish_id === body.dishId);
        if (item) {
          item.quantity = body.quantity;
          item.line_total = item.unit_price * body.quantity;
          state.cart.itemCount = state.cart.items.reduce(
            (sum, entry) => sum + entry.quantity,
            0
          );
          state.cart.subtotal = state.cart.items.reduce(
            (sum, entry) => sum + entry.line_total,
            0
          );
        }
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, cart: state.cart }),
      });
      return;
    }

    if (method === "POST") {
      const body = route.request().postDataJSON() as {
        dishId: string;
        quantity: number;
      };
      if (state.cart) {
        const item = state.cart.items.find((i) => i.dish_id === body.dishId);
        if (item) {
          item.quantity += body.quantity || 1;
          item.line_total = item.unit_price * item.quantity;
          state.cart.itemCount = state.cart.items.reduce(
            (sum, entry) => sum + entry.quantity,
            0
          );
          state.cart.subtotal = state.cart.items.reduce(
            (sum, entry) => sum + entry.line_total,
            0
          );
        }
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, cart: state.cart }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, cart: state.cart }),
    });
  });

  await page.route("**/api/orders/preview", async (route) => {
    state.previewCalls += 1;
    const body = route.request().postDataJSON() as { addressId: string };
    const address =
      ADDRESSES.find((a) => a.id === body.addressId) ?? ADDRESSES[0];
    const cart = state.cart!;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        confirmationId: "00000000-0000-4000-8000-000000000777",
        expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
        restaurant: cart.restaurantName,
        items: cart.items.map((item) => ({
          dishId: item.dish_id,
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unit_price,
          lineTotal: item.line_total,
        })),
        subtotal: cart.subtotal,
        deliveryFee: 30,
        total: cart.subtotal + 30,
        etaMinutes: 28,
        estimatedDeliveryAt: new Date(Date.now() + 28 * 60_000).toISOString(),
        deliveryAddress: `${address.address_line}, ${address.city}, ${address.state} - ${address.postal_code}`,
        requiresConfirmation: false,
        confirmationReason: null,
      }),
    });
  });

  return state;
}

test("signed-in cart mismatch, decline, atomic failure, replace, badge updates, and stale preview invalidation", async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name === "mobile-chrome";
  const state = await setupMockApi(page);

  await page.goto("/");

  // 1. Signed-in render with initial R001 cart and badge = 1
  await expect(
    page.getByRole("heading", { name: "Chaat Hub 1" })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Royal Point 3" })
  ).toBeVisible();
  await expectCartBadgeCount(page, isMobile, 1);

  // 2. Open R002 menu and trigger restaurant mismatch dialog
  await page
    .getByRole("button", { name: "Explore menu for Royal Point 3" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Veg Hakka Noodles" })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Add Veg Hakka Noodles to cart" })
    .click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Replace cart item?");
  await expect(dialog).toContainText("Chaat Hub 1");
  await expect(dialog).toContainText("Royal Point 3");

  // 3. Decline (NO) keeps existing R001 cart and does not call /api/cart/replace
  await dialog.getByRole("button", { name: "NO" }).click();
  await expect(dialog).toBeHidden();
  expect(state.replaceCalls).toBe(0);
  await expectCartBadgeCount(page, isMobile, 1);

  // 4. Failed atomic replacement preserves original R001 cart and badge
  state.failNextReplace = true;
  await page
    .getByRole("button", { name: "Add Veg Hakka Noodles to cart" })
    .click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "YES, CLEAR CART" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: /could not replace/i })
  ).toBeVisible();
  expect(state.replaceCalls).toBe(1);
  expect(state.cart?.restaurantId).toBe("R001");
  await expectCartBadgeCount(page, isMobile, 1);

  // 5. Confirm replacement succeeds, updates active cart to R002 and keeps badge synced
  await page
    .getByRole("button", { name: "Add Veg Hakka Noodles to cart" })
    .click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "YES, CLEAR CART" }).click();
  await expect.poll(() => state.replaceCalls).toBe(2);
  await expect.poll(() => state.cart?.restaurantId).toBe("R002");

  // 6. Open cart, increment quantity (badge updates 1 -> 2), create preview
  await getCartNavButton(page, isMobile).click();
  await expect(
    page.getByRole("heading", { name: "Your cart" })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Royal Point 3" })
  ).toBeVisible();
  await expectCartBadgeCount(page, isMobile, 1);

  await page
    .getByRole("button", { name: "Increase quantity of Veg Hakka Noodles" })
    .click();
  await expectCartBadgeCount(page, isMobile, 2);

  await page.getByRole("button", { name: "Review order" }).click();
  await expect(
    page.getByRole("heading", { name: "Review & verify order" })
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^Place order$/i })).toHaveCount(0);
  await page.getByRole("button", { name: "Verify order" }).click();
  await expect(
    page.getByRole("heading", { name: "Ready to place order" })
  ).toBeVisible();
  await expect(page.getByText("42 MG Road")).toBeVisible();
  expect(state.previewCalls).toBe(1);

  // 7a. Back to cart from verified summary returns to unverified review step (Place order hidden),
  // then Back to cart again returns to editable cart.
  await page.getByRole("button", { name: "Back to cart" }).click();
  await expect(
    page.getByRole("heading", { name: "Ready to place order" })
  ).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "Review & verify order" })
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^Place order$/i })).toHaveCount(0);
  await page.getByRole("button", { name: "Back to cart" }).click();
  await expect(page.getByRole("heading", { name: "Your cart" })).toBeVisible();

  await page.getByRole("button", { name: "Change address" }).click();
  await page.getByRole("radio", { name: /Office/i }).click();
  await expect(page.getByText("100 Indiranagar Main")).toBeVisible();

  // Re-generate preview for Office, then mutate cart and confirm preview does not remain active
  await page.getByRole("button", { name: "Review order" }).click();
  await expect(
    page.getByRole("heading", { name: "Review & verify order" })
  ).toBeVisible();
  await page.getByRole("button", { name: "Verify order" }).click();
  await expect(
    page.getByRole("heading", { name: "Ready to place order" })
  ).toBeVisible();
  await expect(page.getByText("100 Indiranagar Main")).toBeVisible();
  expect(state.previewCalls).toBe(2);

  // Return to Explore and add a mismatch item (confirming cart view reset after cart edit)
  await getExploreNavButton(page, isMobile).click();
  await page
    .getByRole("button", { name: "Explore menu for Royal Point 3" })
    .click();
  await page
    .getByRole("button", { name: "Add one more Veg Hakka Noodles" })
    .click();
  await expectCartBadgeCount(page, isMobile, 3);

  await getCartNavButton(page, isMobile).click();
  await expect(
    page.getByRole("heading", { name: "Ready to place order" })
  ).toBeHidden();
  await expect(page.getByRole("heading", { name: "Your cart" })).toBeVisible();
});
