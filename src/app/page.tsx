"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AccountView } from "@/components/account";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { CartView, MobileCartSheet, ReplaceCartDialog } from "@/components/cart";
import { DiscoverView } from "@/components/discover";
import { GenieDrawer, type GenieDrawerHandle } from "@/components/genie";
import { MenuView } from "@/components/menu";
import { OrdersView, type OrderHistoryItem } from "@/components/orders";
import {
  AppLoadingScreen,
  AppShell,
  type AppTab,
} from "@/components/layout";
import { Toast } from "@/components/ui";
import {
  getNextSelectedAddressId,
  readStoredSelectedAddressId,
  resolveSelectedAddress,
  writeStoredSelectedAddressId,
} from "@/lib/address-selection";
import {
  MAX_DISH_QUANTITY,
  enqueueCartMutation,
  getPendingDishIds,
  replayCartMutations,
  type PendingCartMutation,
} from "@/lib/cart-optimistic";
import {
  ApiError,
  AUTH_CALLBACK_ERROR_MESSAGES,
  formatUserError,
  isExpectedErrorCode,
} from "@/lib/errors";
import type {
  Cart,
  DiscoverFilters,
  Dish,
  Restaurant,
} from "@/types/catalog";
import type { Address, OrderPreview } from "@/types/checkout";

type User = { id: string; email: string };

type Profile = {
  full_name?: string;
  phone?: string | null;
  diet?: string;
  allergens?: string[];
  default_budget?: number | null;
  preferred_city?: string | null;
};

type TrackingData = {
  order: {
    id: string;
    restaurant_id: string;
    status: string;
    subtotal: number;
    delivery_fee: number;
    total_amount: number;
    estimated_delivery: string | null;
    created_at: string;
    updated_at: string;
  };
  events: {
    previous_status: string | null;
    new_status: string;
    event_source: string;
    created_at: string;
  }[];
  items?: {
    id: string;
    dish_id: string;
    dish_name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }[];
};

const CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
];

const CITY_DEFAULT_COORDS: Record<string, { lat: string; lng: string }> = {
  Bengaluru: { lat: "12.9716", lng: "77.5946" },
  Mumbai: { lat: "19.0760", lng: "72.8777" },
  Delhi: { lat: "28.6139", lng: "77.2090" },
  Hyderabad: { lat: "17.3850", lng: "78.4867" },
  Chennai: { lat: "13.0827", lng: "80.2707" },
  Pune: { lat: "18.5204", lng: "73.8567" },
};

const ALLERGENS = [
  "dairy",
  "egg",
  "gluten",
  "peanut",
  "shellfish",
  "soy",
  "tree_nut",
];

async function api<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(url, {
    ...options,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(
      data.error || data.message || `Request failed (${response.status})`,
      response.status
    );
  }

  return data as T;
}

async function fetchCurrentSession(): Promise<User | null> {
  const response = await fetch("/api/auth/me", {
    credentials: "same-origin",
  });

  if (response.status === 401) {
    return null;
  }

  const auth = (await response.json().catch(() => ({}))) as {
    authenticated?: boolean;
    user?: User | null;
    error?: string;
    message?: string;
  };

  if (!response.ok) {
    throw new ApiError(
      auth.error || auth.message || `Request failed (${response.status})`,
      response.status
    );
  }

  if (!auth.authenticated || !auth.user) {
    return null;
  }

  return auth.user;
}

function consumeAuthErrorFromUrl(): string | null {
  if (typeof window === "undefined") return null;

  const url = new URL(window.location.href);
  const authError = url.searchParams.get("auth_error");
  if (!authError) return null;

  url.searchParams.delete("auth_error");
  const nextQuery = url.searchParams.toString();
  const nextUrl = `${url.pathname}${nextQuery ? `?${nextQuery}` : ""}${url.hash}`;
  window.history.replaceState(null, "", nextUrl);

  return (
    AUTH_CALLBACK_ERROR_MESSAGES[authError] ||
    "Authentication could not be completed. Please try signing in again."
  );
}

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "signup" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cartError, setCartError] = useState("");
  const [ordersError, setOrdersError] = useState("");
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState("");
  const genieDrawerRef = useRef<GenieDrawerHandle | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] =
    useState<Restaurant | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [cart, setCart] = useState<Cart | null>(null);

  const [city, setCity] = useState("Bengaluru");
  const [cuisine, setCuisine] = useState("");
  const [diet, setDiet] = useState("any");
  const [openNow, setOpenNow] = useState(false);
  const [search, setSearch] = useState("");
  const [restaurantsLoading, setRestaurantsLoading] = useState(false);
  const [restaurantsError, setRestaurantsError] = useState("");
  const [menuLoading, setMenuLoading] = useState(false);
  const [menuError, setMenuError] = useState("");
  const [pendingDishId, setPendingDishId] = useState<string | null>(null);
  const [pendingDishIds, setPendingDishIds] = useState<Set<string>>(
    () => new Set()
  );
  const [isCartSyncing, setIsCartSyncing] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState<{
    dish: Dish;
    quantity: number;
    targetRestaurant: Restaurant;
    currentRestaurantName: string;
    currentItemCount: number;
  } | null>(null);

  const [profileFullName, setProfileFullName] = useState("");
  const [profileDiet, setProfileDiet] = useState("any");
  const [profileAllergens, setProfileAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState("2000");
  const [profileCity, setProfileCity] = useState("Bengaluru");

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const selectedAddressIdRef = useRef("");
  const currentUserIdRef = useRef<string | null>(null);
  useEffect(() => {
    selectedAddressIdRef.current = selectedAddressId;
  }, [selectedAddressId]);
  useEffect(() => {
    currentUserIdRef.current = user?.id ?? null;
  }, [user]);
  const [accountInitialSection, setAccountInitialSection] = useState<
    "personal" | "preferences" | "addresses"
  >("preferences");
  const [accountFocusToken, setAccountFocusToken] = useState(0);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addressLine, setAddressLine] = useState("");
  const [addressLabel, setAddressLabel] = useState("Home");
  const [addressCity, setAddressCity] = useState("Bengaluru");
  const [addressState, setAddressState] = useState("Karnataka");
  const [postalCode, setPostalCode] = useState("");
  const [latitude, setLatitude] = useState("12.9716");
  const [longitude, setLongitude] = useState("77.5946");

  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [cartReviewOpen, setCartReviewOpen] = useState(false);
  const [cartLoading, setCartLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [confirmOrderDialogOpen, setConfirmOrderDialogOpen] = useState(false);
  const [orders, setOrders] = useState<OrderHistoryItem[]>([]);
  const [reorderingOrderId, setReorderingOrderId] = useState<string | null>(null);
  const [ordersFocusDetailsToken, setOrdersFocusDetailsToken] = useState(0);
  const [activeOrder, setActiveOrder] = useState<{
    orderId: string;
    status: string;
  } | null>(null);
  const [tracking, setTracking] = useState<TrackingData | null>(null);

  const [activeTab, setActiveTab] = useState<
    "discover" | "cart" | "profile" | "orders"
  >("discover");

  const filtersRef = useRef<DiscoverFilters>({ city, cuisine, diet, openNow });
  useEffect(() => {
    filtersRef.current = { city, cuisine, diet, openNow };
  }, [city, cuisine, diet, openNow]);

  const authCallbackHandledRef = useRef(false);
  const authCallbackErrorRef = useRef<string | null>(null);
  const restaurantsRequestIdRef = useRef(0);
  const menuRequestIdRef = useRef(0);
  const cartMutationInFlightRef = useRef(false);
  const confirmedCartRef = useRef<Cart | null>(null);
  const cartQueueRef = useRef<PendingCartMutation[]>([]);
  const cartNextSeqRef = useRef(0);
  const cartInFlightSeqRef = useRef<number | null>(null);
  const cartLoadRequestIdRef = useRef(0);
  const cartSessionEpochRef = useRef(0);
  const trackingInFlightOrderIdRef = useRef<string | null>(null);

  const syncCartUiState = useCallback(() => {
    const queue = cartQueueRef.current;
    setCart(replayCartMutations(confirmedCartRef.current, queue));
    setPendingDishIds(getPendingDishIds(queue));
    setPendingDishId(queue[0]?.dishId ?? null);
    setIsCartSyncing(queue.length > 0);
  }, []);

  const loadRestaurants = useCallback(
    async (overrideFilters?: Partial<DiscoverFilters>) => {
      const requestId = ++restaurantsRequestIdRef.current;
      const activeFilters: DiscoverFilters = {
        ...filtersRef.current,
        ...overrideFilters,
      };
      const params = new URLSearchParams({
        city: activeFilters.city,
        limit: "50",
        offset: "0",
      });

      if (activeFilters.cuisine.trim()) {
        params.set("cuisine", activeFilters.cuisine.trim());
      }
      if (activeFilters.diet !== "any") {
        params.set("diet", activeFilters.diet);
      }
      if (activeFilters.openNow) {
        params.set("openNow", "true");
      }

      setRestaurantsLoading(true);
      setRestaurantsError("");

      try {
        const data = await api<{
          restaurants: Restaurant[];
          pagination: { total: number };
        }>(`/api/restaurants?${params.toString()}`);

        if (requestId !== restaurantsRequestIdRef.current) {
          return;
        }

        setRestaurants(data.restaurants || []);
      } catch (err) {
        if (requestId !== restaurantsRequestIdRef.current) {
          return;
        }

        setRestaurantsError(
          formatUserError(
            err,
            "Could not load restaurants right now. Please try again."
          )
        );
      } finally {
        if (requestId === restaurantsRequestIdRef.current) {
          setRestaurantsLoading(false);
        }
      }
    },
    []
  );

  const loadCart = useCallback(async () => {
    const requestId = ++cartLoadRequestIdRef.current;
    const requestEpoch = cartSessionEpochRef.current;
    setCartLoading(true);
    try {
      const data = await api<{ cart: Cart | null }>("/api/cart");
      if (
        requestEpoch !== cartSessionEpochRef.current ||
        requestId !== cartLoadRequestIdRef.current
      ) {
        return;
      }
      confirmedCartRef.current = data.cart ?? null;
      setCartError("");
      syncCartUiState();
    } catch (err) {
      if (
        requestEpoch !== cartSessionEpochRef.current ||
        requestId !== cartLoadRequestIdRef.current
      ) {
        return;
      }
      if (
        isExpectedErrorCode(err, "ACTIVE_CART_NOT_FOUND") ||
        isExpectedErrorCode(err, "AUTHENTICATION_REQUIRED")
      ) {
        confirmedCartRef.current = null;
        setCartError("");
        syncCartUiState();
        return;
      }

      setCartError(
        formatUserError(err, "Could not load your cart. Please try again.")
      );
    } finally {
      if (
        requestEpoch === cartSessionEpochRef.current &&
        requestId === cartLoadRequestIdRef.current
      ) {
        setCartLoading(false);
      }
    }
  }, [syncCartUiState]);

  const loadOrders = useCallback(
    async (preferredActiveOrder?: { orderId: string; status: string }) => {
      try {
        const data = await api<{
          orders: OrderHistoryItem[];
        }>("/api/orders");

        const loadedOrders = data.orders || [];
        setOrders(loadedOrders);
        setOrdersError("");
        setTrackingError("");

        if (preferredActiveOrder) {
          setActiveOrder(preferredActiveOrder);
          return;
        }

        const latestOrder = loadedOrders[0];

        setActiveOrder((current) => {
          if (current) {
            const match = loadedOrders.find((o) => o.id === current.orderId);
            if (match) return { orderId: match.id, status: match.status };
          }
          return latestOrder
            ? { orderId: latestOrder.id, status: latestOrder.status }
            : null;
        });
      } catch (err) {
        if (isExpectedErrorCode(err, "AUTHENTICATION_REQUIRED")) {
          setOrders([]);
          setActiveOrder(null);
          setTracking(null);
          setOrdersError("");
          setTrackingError("");
          return;
        }

        if (preferredActiveOrder) {
          setActiveOrder(preferredActiveOrder);
        }

        setOrdersError(
          formatUserError(err, "Could not load your orders. Please try again.")
        );
      }
    },
    []
  );

  const loadAccountData = useCallback(
    async (options?: { userId?: string; preferredAddressId?: string }) => {
      const [profileResult, addressResult] = await Promise.all([
        api<{ profile: Profile | null }>("/api/profile"),
        api<{ addresses: Address[] }>("/api/addresses"),
      ]);

      const currentProfile = profileResult.profile;

      if (currentProfile) {
        setProfileFullName(currentProfile.full_name || "");
        setProfileDiet(currentProfile.diet || "any");
        setProfileAllergens(currentProfile.allergens || []);
        setBudget(
          currentProfile.default_budget == null
            ? ""
            : String(currentProfile.default_budget)
        );
        setProfileCity(currentProfile.preferred_city || "Bengaluru");
      }

      const savedAddresses = addressResult.addresses || [];
      setAddresses(savedAddresses);

      const effectiveUserId = options?.userId ?? currentUserIdRef.current;
      const nextSelectedId = getNextSelectedAddressId({
        addresses: savedAddresses,
        preferredAddressId: options?.preferredAddressId,
        currentSelectedAddressId: selectedAddressIdRef.current,
        storedSelectedAddressId: readStoredSelectedAddressId(effectiveUserId),
      });

      selectedAddressIdRef.current = nextSelectedId;
      setSelectedAddressId(nextSelectedId);
      writeStoredSelectedAddressId(effectiveUserId, nextSelectedId);
    },
    []
  );

  const refreshApp = useCallback(async () => {
    setLoading(true);
    authCallbackErrorRef.current = null;
    setError("");

    try {
      const currentUser = await fetchCurrentSession();
      if (!currentUser) {
        setUser(null);
        return;
      }

      setUser(currentUser);
      currentUserIdRef.current = currentUser.id;

      await Promise.all([
        loadAccountData({ userId: currentUser.id }),
        loadCart(),
        loadRestaurants(),
        loadOrders(),
      ]);
    } catch (err) {
      if (isExpectedErrorCode(err, "AUTHENTICATION_REQUIRED")) {
        setUser(null);
        return;
      }

      setError(
        formatUserError(
          err,
          "Could not load your account right now. Please try again."
        )
      );
    } finally {
      setLoading(false);
    }
  }, [loadAccountData, loadCart, loadOrders, loadRestaurants]);

  useEffect(() => {
    let cancelled = false;

    if (!authCallbackHandledRef.current) {
      authCallbackHandledRef.current = true;
      authCallbackErrorRef.current = consumeAuthErrorFromUrl();
    }

    async function bootstrap() {
      try {
        const currentUser = await fetchCurrentSession();
        if (cancelled) return;

        if (typeof window !== "undefined") {
          const url = new URL(window.location.href);
          if (url.searchParams.get("auth") === "forgot") {
            setAuthMode("forgot");
            url.searchParams.delete("auth");
            const q = url.searchParams.toString();
            window.history.replaceState(
              null,
              "",
              `${url.pathname}${q ? `?${q}` : ""}${url.hash}`
            );
          }
        }

        if (authCallbackErrorRef.current) {
          setError(authCallbackErrorRef.current);
        }

        if (!currentUser) {
          setUser(null);
          return;
        }

        setUser(currentUser);
        currentUserIdRef.current = currentUser.id;

        await Promise.all([
          loadAccountData({ userId: currentUser.id }),
          loadCart(),
          loadRestaurants(),
          loadOrders(),
        ]);
      } catch (err) {
        if (cancelled) return;

        if (isExpectedErrorCode(err, "AUTHENTICATION_REQUIRED")) {
          setUser(null);
          return;
        }

        setError(
          formatUserError(
            err,
            "Could not load your account right now. Please try again."
          )
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [loadAccountData, loadCart, loadOrders, loadRestaurants]);

  async function handleAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      if (authMode === "forgot") {
        const result = await api<{ success: boolean; message: string }>(
          "/api/auth/forgot-password",
          {
            method: "POST",
            body: JSON.stringify({ email }),
          }
        );

        setNotice(
          result.message ||
            "If an account exists for that email, a password reset link has been sent."
        );
        return;
      }

      if (authMode === "signup") {
        const result = await api<{
          user: User;
          emailConfirmationRequired: boolean;
        }>("/api/auth/signup", {
          method: "POST",
          body: JSON.stringify({ email, password, fullName }),
        });

        if (result.emailConfirmationRequired) {
          setNotice(
            "Account created. Check your email to confirm your account, then log in."
          );
          setAuthMode("login");
          return;
        }
      } else {
        await api("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
      }

      authCallbackErrorRef.current = null;
      await refreshApp();
      setPassword("");
    } catch (err) {
      setError(formatUserError(err, "Authentication failed. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
      authCallbackErrorRef.current = null;
      cartSessionEpochRef.current++;
      cartLoadRequestIdRef.current++;
      confirmedCartRef.current = null;
      cartQueueRef.current = [];
      cartInFlightSeqRef.current = null;
      cartMutationInFlightRef.current = false;
      setUser(null);
      setCart(null);
      setCartError("");
      setRestaurants([]);
      setSelectedRestaurant(null);
      setDishes([]);
      setSearch("");
      setRestaurantsError("");
      setMenuError("");
      setPendingDishId(null);
      setPendingDishIds(new Set());
      setIsCartSyncing(false);
      setReplaceTarget(null);
      setProfileFullName("");
      setProfileDiet("any");
      setProfileAllergens([]);
      setBudget("2000");
      setProfileCity("Bengaluru");
      setAddresses([]);
      writeStoredSelectedAddressId(currentUserIdRef.current, "");
      currentUserIdRef.current = null;
      selectedAddressIdRef.current = "";
      setSelectedAddressId("");
      setPreview(null);
      setCartReviewOpen(false);
      setConfirmOrderDialogOpen(false);
      setOrders([]);
      setReorderingOrderId(null);
      setOrdersFocusDetailsToken(0);
      setActiveOrder(null);
      setOrdersError("");
      setTracking(null);
      setActiveTab("discover");
      setNotice("You have been logged out.");
    } catch (err) {
      setError(formatUserError(err, "Logout failed. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  async function searchRestaurantsNow(override?: Partial<DiscoverFilters>) {
    await loadRestaurants(override);
  }

  function resetRestaurantFilters() {
    setCuisine("");
    setDiet("any");
    setOpenNow(false);
    setSearch("");
    void loadRestaurants({
      city,
      cuisine: "",
      diet: "any",
      openNow: false,
    });
  }

  async function openMenu(restaurant: Restaurant) {
    const requestId = ++menuRequestIdRef.current;
    setSelectedRestaurant(restaurant);
    setDishes([]);
    setMenuLoading(true);
    setMenuError("");
    setError("");

    try {
      const params = new URLSearchParams();
      if (profileDiet !== "any") params.set("diet", profileDiet);

      profileAllergens.forEach((allergen) =>
        params.append("allergen", allergen)
      );

      const suffix = params.toString() ? `?${params.toString()}` : "";
      const result = await api<{ restaurant: Restaurant; dishes: Dish[] }>(
        `/api/restaurants/${restaurant.id}/menu${suffix}`
      );

      if (requestId !== menuRequestIdRef.current) {
        return;
      }

      setDishes(result.dishes || []);
    } catch (err) {
      if (requestId !== menuRequestIdRef.current) {
        return;
      }

      setMenuError(
        formatUserError(err, "Menu loading failed. Please try again.")
      );
    } finally {
      if (requestId === menuRequestIdRef.current) {
        setMenuLoading(false);
      }
    }
  }

  const drainCartQueue = useCallback(async () => {
    if (cartMutationInFlightRef.current) return;
    cartMutationInFlightRef.current = true;
    const workerEpoch = cartSessionEpochRef.current;

    try {
      while (cartQueueRef.current.length > 0) {
        if (workerEpoch !== cartSessionEpochRef.current) {
          return;
        }

        const task = cartQueueRef.current[0];
        cartInFlightSeqRef.current = task.seq;

        try {
          let result: { cart?: Cart };

          if (task.kind === "add") {
            result = await api<{ cart?: Cart }>("/api/cart", {
              method: "POST",
              body: JSON.stringify({
                dishId: task.dishId,
                quantity: task.quantity,
              }),
            });
          } else if (task.kind === "replace") {
            result = await api<{ cart?: Cart }>("/api/cart/replace", {
              method: "POST",
              body: JSON.stringify({
                dishId: task.dishId,
                quantity: task.quantity,
              }),
            });
          } else if (task.kind === "setQuantity") {
            result = await api<{ cart?: Cart }>("/api/cart", {
              method: "PATCH",
              body: JSON.stringify({
                dishId: task.dishId,
                quantity: task.quantity,
              }),
            });
          } else {
            result = await api<{ cart?: Cart }>(
              `/api/cart?dishId=${encodeURIComponent(task.dishId)}`,
              {
                method: "DELETE",
              }
            );
          }

          if (workerEpoch !== cartSessionEpochRef.current) {
            return;
          }

          cartQueueRef.current = cartQueueRef.current.filter(
            (entry) => entry.seq !== task.seq
          );

          if (result.cart) {
            cartLoadRequestIdRef.current++;
            confirmedCartRef.current = result.cart;
            setCartError("");
            syncCartUiState();
          } else {
            syncCartUiState();
            await loadCart();
          }

          if (task.kind === "add" || task.kind === "replace") {
            setNotice(`${task.dish.name} added to your cart.`);
          }
        } catch (err) {
          if (workerEpoch !== cartSessionEpochRef.current) {
            return;
          }

          const remaining = cartQueueRef.current.filter(
            (entry) => entry.seq !== task.seq
          );

          const isUncertainFailure =
            !(err instanceof ApiError) || err.status >= 500 || err.status === 0;

          if (task.kind === "replace") {
            // If atomic replacement failed, drop queued follow-up edits intended
            // for the target restaurant until another replace/add is queued.
            const pruned: PendingCartMutation[] = [];
            let droppingForFailedReplace = true;
            for (const entry of remaining) {
              if (entry.kind === "replace") {
                droppingForFailedReplace = false;
                pruned.push(entry);
              } else if (!droppingForFailedReplace) {
                pruned.push(entry);
              }
            }
            cartQueueRef.current = pruned;
          } else if (!isUncertainFailure) {
            // Drop dependent follow-up mutations for this dish until a new add.
            const pruned: PendingCartMutation[] = [];
            let skippingDish = true;
            for (const entry of remaining) {
              if (entry.dishId === task.dishId) {
                if (entry.kind === "add") {
                  skippingDish = false;
                  pruned.push(entry);
                } else if (!skippingDish) {
                  pruned.push(entry);
                }
              } else {
                pruned.push(entry);
              }
            }
            cartQueueRef.current = pruned;
          } else {
            cartQueueRef.current = remaining;
          }

          setNotice("");
          setError(
            formatUserError(
              err,
              task.kind === "replace"
                ? "Could not replace your cart. Your previous cart has been kept."
                : task.kind === "add"
                  ? "Could not add item. Please try again."
                  : task.kind === "remove"
                    ? "Could not remove item. Please try again."
                    : "Cart update failed. Please try again."
            )
          );
          syncCartUiState();

          if (isUncertainFailure) {
            await loadCart();
          }
        } finally {
          cartInFlightSeqRef.current = null;
        }
      }
    } finally {
      if (workerEpoch === cartSessionEpochRef.current) {
        cartInFlightSeqRef.current = null;
        cartMutationInFlightRef.current = false;
      }
    }
  }, [loadCart, syncCartUiState]);

  function addDish(dish: Dish) {
    const displayedCart = replayCartMutations(
      confirmedCartRef.current,
      cartQueueRef.current
    );
    const targetRestaurantId = dish.restaurant_id ?? selectedRestaurant?.id;
    const isClosedRestaurant = Boolean(
      selectedRestaurant &&
        targetRestaurantId === selectedRestaurant.id &&
        !selectedRestaurant.is_open
    );
    const isRestaurantMismatch = Boolean(
      displayedCart &&
        displayedCart.items.length > 0 &&
        targetRestaurantId &&
        displayedCart.restaurantId !== targetRestaurantId
    );

    if (isRestaurantMismatch && displayedCart && targetRestaurantId) {
      const targetRestaurant =
        selectedRestaurant?.id === targetRestaurantId
          ? selectedRestaurant
          : restaurants.find((item) => item.id === targetRestaurantId) ?? null;

      if (targetRestaurant) {
        setReplaceTarget({
          dish,
          quantity: 1,
          targetRestaurant,
          currentRestaurantName: displayedCart.restaurantName,
          currentItemCount: displayedCart.itemCount,
        });
        return;
      }
    }
    const currentDishQty =
      displayedCart && displayedCart.restaurantId === targetRestaurantId
        ? (displayedCart.items.find((item) => item.dish_id === dish.id)
            ?.quantity ?? 0)
        : 0;

    if (currentDishQty >= MAX_DISH_QUANTITY) {
      setError("You can add up to 50 of the same dish per order.");
      return;
    }

    const canApplyOptimistic = Boolean(
      !isClosedRestaurant &&
        !isRestaurantMismatch &&
        targetRestaurantId &&
        (selectedRestaurant?.id === targetRestaurantId ||
          displayedCart?.restaurantId === targetRestaurantId)
    );

    const mutation: PendingCartMutation = {
      seq: ++cartNextSeqRef.current,
      kind: "add",
      dishId: dish.id,
      quantity: 1,
      dish,
      restaurant:
        selectedRestaurant?.id === targetRestaurantId
          ? selectedRestaurant
          : null,
      applyOptimistic: canApplyOptimistic,
    };

    setError("");
    setPreview(null);
    setConfirmOrderDialogOpen(false);
    cartQueueRef.current = enqueueCartMutation(
      cartQueueRef.current,
      mutation,
      cartInFlightSeqRef.current
    );
    syncCartUiState();
    void drainCartQueue();
  }

  function confirmReplaceCart() {
    if (!replaceTarget) return;

    const target = replaceTarget;
    setReplaceTarget(null);
    setError("");
    setNotice("");
    setPreview(null);
    setConfirmOrderDialogOpen(false);

    const mutation: PendingCartMutation = {
      seq: ++cartNextSeqRef.current,
      kind: "replace",
      dishId: target.dish.id,
      quantity: target.quantity,
      dish: target.dish,
      restaurant: target.targetRestaurant,
    };

    cartQueueRef.current = enqueueCartMutation(
      cartQueueRef.current,
      mutation,
      cartInFlightSeqRef.current
    );
    syncCartUiState();
    void drainCartQueue();
  }

  function updateQuantity(dishId: string, quantity: number) {
    if (quantity < 1) {
      removeDish(dishId);
      return;
    }

    if (quantity > MAX_DISH_QUANTITY) {
      setError("You can add up to 50 of the same dish per order.");
      return;
    }

    const mutation: PendingCartMutation = {
      seq: ++cartNextSeqRef.current,
      kind: "setQuantity",
      dishId,
      quantity,
    };

    setError("");
    setPreview(null);
    setConfirmOrderDialogOpen(false);
    cartQueueRef.current = enqueueCartMutation(
      cartQueueRef.current,
      mutation,
      cartInFlightSeqRef.current
    );
    syncCartUiState();
    void drainCartQueue();
  }

  function removeDish(dishId: string) {
    const mutation: PendingCartMutation = {
      seq: ++cartNextSeqRef.current,
      kind: "remove",
      dishId,
    };

    setError("");
    setPreview(null);
    setConfirmOrderDialogOpen(false);
    cartQueueRef.current = enqueueCartMutation(
      cartQueueRef.current,
      mutation,
      cartInFlightSeqRef.current
    );
    syncCartUiState();
    void drainCartQueue();
  }

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await api("/api/profile", {
        method: "PATCH",
        body: JSON.stringify({
          diet: profileDiet,
          allergens: profileAllergens,
          defaultBudget: budget.trim() ? Number(budget) : null,
          preferredCity: profileCity,
        }),
      });

      await loadAccountData({ userId: user?.id });
      setPreview(null);
      setConfirmOrderDialogOpen(false);
      setNotice("Your food preferences have been saved.");
    } catch (err) {
      setError(formatUserError(err, "Profile save failed. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  async function createAddress(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const result = await api<{ address: Address }>("/api/addresses", {
        method: "POST",
        body: JSON.stringify({
          label: addressLabel,
          addressLine,
          city: addressCity,
          state: addressState,
          postalCode,
          latitude: Number(latitude),
          longitude: Number(longitude),
          isDefault: addresses.length === 0,
        }),
      });

      await loadAccountData({
        userId: user?.id,
        preferredAddressId: result.address.id,
      });
      setPreview(null);
      setConfirmOrderDialogOpen(false);
      setShowAddressForm(false);
      setAddressLine("");
      setPostalCode("");
      setNotice("Delivery address saved and selected for checkout.");
    } catch (err) {
      setError(formatUserError(err, "Address save failed. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  async function deleteAddress(id: string) {
    setBusy(true);
    setError("");
    try {
      await api(`/api/addresses?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (selectedAddressIdRef.current === id) {
        selectedAddressIdRef.current = "";
        writeStoredSelectedAddressId(user?.id, "");
      }
      await loadAccountData({ userId: user?.id });
      setPreview(null);
      setConfirmOrderDialogOpen(false);
      setNotice("Address removed.");
    } catch (err) {
      setError(
        formatUserError(err, "Address removal failed. Please try again.")
      );
    } finally {
      setBusy(false);
    }
  }

  async function createOrderPreview() {
    if (cartMutationInFlightRef.current || cartQueueRef.current.length > 0) {
      return;
    }

    const matchedAddress = addresses.find(
      (address) => address.id === selectedAddressId
    );
    if (!selectedAddressId || !matchedAddress) {
      setError(
        selectedAddressId
          ? "The selected delivery address is no longer available. Please select a valid saved address."
          : "Please add and select a delivery address first."
      );
      openAccountAddresses();
      return;
    }

    setPreviewLoading(true);
    setError("");
    setNotice("");

    try {
      const result = await api<{
        success: boolean;
        confirmationId: string;
      } & OrderPreview>("/api/orders/preview", {
        method: "POST",
        body: JSON.stringify({ addressId: selectedAddressId }),
      });

      setPreview(result);
      setConfirmOrderDialogOpen(false);
      setActiveTab("cart");
    } catch (err) {
      setError(formatUserError(err, "Order preview failed. Please try again."));
    } finally {
      setPreviewLoading(false);
    }
  }

  async function confirmAndPlaceOrder() {
    if (!preview?.confirmationId || placingOrder) return;

    const expiresAtMs = new Date(preview.expiresAt).getTime();
    if (Number.isFinite(expiresAtMs) && Date.now() >= expiresAtMs) {
      setConfirmOrderDialogOpen(false);
      setError(
        "This order preview has expired. Please refresh your preview to continue."
      );
      return;
    }

    setPlacingOrder(true);
    setError("");
    setNotice("");

    try {
      await api("/api/orders/approve", {
        method: "POST",
        body: JSON.stringify({
          confirmationId: preview.confirmationId,
        }),
      });

      const result = await api<{
        order: { orderId: string; status: string };
      }>("/api/orders/place", {
        method: "POST",
        body: JSON.stringify({
          confirmationId: preview.confirmationId,
        }),
      });

      // Order placed atomically by the server: clear local cart immediately
      // and transition straight to order tracking without blocking on extra
      // full cart/orders round trips.
      cartLoadRequestIdRef.current++;
      confirmedCartRef.current = null;
      cartQueueRef.current = [];
      cartInFlightSeqRef.current = null;
      setCart(null);
      setPendingDishId(null);
      setPendingDishIds(new Set());
      setIsCartSyncing(false);
      setConfirmOrderDialogOpen(false);
      setTracking(null);
      setActiveOrder(result.order);
      setPreview(null);
      setCartReviewOpen(false);
      setOrdersFocusDetailsToken((n) => n + 1);
      setActiveTab("orders");
      setNotice("Order placed successfully!");
      void loadOrders(result.order);
    } catch (err) {
      setError(
        formatUserError(err, "Order placement failed. Please try again.")
      );
    } finally {
      setPlacingOrder(false);
    }
  }

  const trackOrder = useCallback(async (orderId: string) => {
    // Prevent overlapping duplicate tracking requests for the same order.
    if (trackingInFlightOrderIdRef.current === orderId) {
      return;
    }
    trackingInFlightOrderIdRef.current = orderId;
    setTrackingLoading(true);
    setTrackingError("");
    setError("");
    try {
      const result = await api<TrackingData>(`/api/orders/${orderId}/track`);
      if (trackingInFlightOrderIdRef.current === orderId) {
        setTracking(result);
      }
    } catch (err) {
      const msg = formatUserError(err, "Tracking failed. Please try again.");
      if (trackingInFlightOrderIdRef.current === orderId) {
        setTrackingError(msg);
        setError(msg);
      }
    } finally {
      if (trackingInFlightOrderIdRef.current === orderId) {
        trackingInFlightOrderIdRef.current = null;
        setTrackingLoading(false);
      }
    }
  }, []);

  async function handleReorderOrder(order: OrderHistoryItem) {
    if (reorderingOrderId) return;
    if (order.restaurant_is_open === false) {
      setError("This restaurant is currently closed and cannot accept new orders.");
      return;
    }
    const orderItems = order.items ?? [];
    if (orderItems.length === 0) {
      setError("No items were found for this order to reorder.");
      return;
    }

    setReorderingOrderId(order.id);
    setError("");
    setNotice("");

    try {
      const params = new URLSearchParams();
      if (profileDiet !== "any") params.set("diet", profileDiet);
      profileAllergens.forEach((allergen) =>
        params.append("allergen", allergen)
      );
      const suffix = params.toString() ? `?${params.toString()}` : "";
      const menuResult = await api<{ restaurant: Restaurant; dishes: Dish[] }>(
        `/api/restaurants/${order.restaurant_id}/menu${suffix}`
      );

      if (!menuResult.restaurant.is_open) {
        setError(
          `${menuResult.restaurant.name} is currently closed and cannot accept new orders.`
        );
        return;
      }

      const dishById = new Map(menuResult.dishes.map((d) => [d.id, d]));
      const available: { dish: Dish; quantity: number }[] = [];
      let skipped = 0;

      for (const item of orderItems) {
        const match = dishById.get(item.dish_id);
        if (match) {
          available.push({
            dish: match,
            quantity: Math.max(1, Math.min(MAX_DISH_QUANTITY, item.quantity)),
          });
        } else {
          skipped++;
        }
      }

      if (available.length === 0) {
        setError(
          "None of the items from this order are currently available or match your dietary and allergen settings."
        );
        return;
      }

      const currentCart = confirmedCartRef.current;
      const hasOtherRestaurantCart = Boolean(
        currentCart &&
          currentCart.items.length > 0 &&
          currentCart.restaurantId !== order.restaurant_id
      );

      if (hasOtherRestaurantCart && currentCart) {
        // Reuse existing confirmation dialog before replacing another restaurant's cart.
        setReplaceTarget({
          dish: available[0].dish,
          quantity: available[0].quantity,
          targetRestaurant: menuResult.restaurant,
          currentRestaurantName: currentCart.restaurantName,
          currentItemCount: currentCart.itemCount,
        });
        setNotice(
          available.length > 1
            ? "Confirm replacing your cart to add the first available item; you can add the rest from the menu."
            : "Confirm replacing your cart to reorder from this restaurant."
        );
        return;
      }

      for (const entry of available) {
        await api<{ cart?: Cart }>("/api/cart", {
          method: "POST",
          body: JSON.stringify({
            dishId: entry.dish.id,
            quantity: entry.quantity,
          }),
        });
      }

      setPreview(null);
      setCartReviewOpen(false);
      setConfirmOrderDialogOpen(false);
      await loadCart();
      setActiveTab("cart");
      setNotice(
        skipped > 0
          ? `Added ${available.length} available item${available.length === 1 ? "" : "s"} to your cart. ${skipped} item${skipped === 1 ? " was" : "s were"} skipped because of availability or your safety preferences.`
          : `Added ${available.length} item${available.length === 1 ? "" : "s"} from ${menuResult.restaurant.name} to your cart.`
      );
    } catch (err) {
      setError(formatUserError(err, "Could not reorder this order. Please try again."));
    } finally {
      setReorderingOrderId(null);
    }
  }

  function toggleAllergen(allergen: string) {
    setProfileAllergens((current) =>
      current.includes(allergen)
        ? current.filter((item) => item !== allergen)
        : [...current, allergen]
    );
  }

  const filteredRestaurants = restaurants.filter((restaurant) => {
    const term = search.toLowerCase();
    return (
      restaurant.name.toLowerCase().includes(term) ||
      restaurant.cuisine.toLowerCase().includes(term) ||
      restaurant.description.toLowerCase().includes(term)
    );
  });

  const selectedAddress = resolveSelectedAddress(addresses, selectedAddressId);

  function selectDeliveryAddress(addressId: string) {
    if (!addresses.some((address) => address.id === addressId)) {
      return;
    }
    selectedAddressIdRef.current = addressId;
    setSelectedAddressId(addressId);
    writeStoredSelectedAddressId(user?.id, addressId);
    setPreview(null);
    setConfirmOrderDialogOpen(false);
  }

  const cartRestaurantCity =
    cart?.restaurantCity ||
    (cart?.restaurantId
      ? restaurants.find((item) => item.id === cart.restaurantId)?.city
      : undefined) ||
    "";

  const cityMismatch = Boolean(
    cart &&
      cart.items.length > 0 &&
      cartRestaurantCity.trim() &&
      selectedAddress?.city?.trim() &&
      cartRestaurantCity.trim().toLowerCase() !==
        selectedAddress.city.trim().toLowerCase()
  );

  function handleNavigate(tab: AppTab) {
    setActiveTab(tab);
    setSelectedRestaurant(null);
    if (tab !== "cart") {
      setCartReviewOpen(false);
    }
    if (tab !== "orders") {
      setOrdersFocusDetailsToken(0);
    }
    if (tab !== "profile") {
      setAccountInitialSection("preferences");
    }
  }

  function openAccountAddresses() {
    setSelectedRestaurant(null);
    setAccountInitialSection("addresses");
    setAccountFocusToken((n) => n + 1);
    setActiveTab("profile");
  }

  if (loading) {
    return <AppLoadingScreen />;
  }

  if (!user) {
    return (
      <AuthScreen
        authMode={authMode}
        onAuthModeChange={(mode) => {
          setAuthMode(mode);
          setError("");
          setNotice("");
        }}
        email={email}
        onEmailChange={setEmail}
        password={password}
        onPasswordChange={setPassword}
        fullName={fullName}
        onFullNameChange={setFullName}
        onSubmit={handleAuth}
        busy={busy}
        error={error}
        notice={notice}
        onDismissError={() => setError("")}
        onDismissNotice={() => setNotice("")}
      />
    );
  }

  return (
    <AppShell
      activeTab={activeTab}
      onNavigate={handleNavigate}
      cartItemCount={cart?.itemCount || 0}
      city={city}
      userEmail={user.email}
      onLogout={logout}
      busy={busy}
    >
      {(error || notice) && (
        <div className="pointer-events-none fixed right-4 top-[76px] z-40 flex w-[min(calc(100%-32px),420px)] flex-col gap-2 md:top-[84px]">
          {error && (
            <div className="pointer-events-auto">
              <Toast
                tone="error"
                message={error}
                onDismiss={() => setError("")}
              />
            </div>
          )}

          {notice && (
            <div className="pointer-events-auto">
              <Toast
                tone="success"
                message={notice}
                onDismiss={() => setNotice("")}
              />
            </div>
          )}
        </div>
      )}

        {activeTab === "discover" && (
          <>
            {!selectedRestaurant ? (
              <DiscoverView
                restaurants={filteredRestaurants}
                filteredCount={filteredRestaurants.length}
                city={city}
                cuisine={cuisine}
                diet={diet}
                openNow={openNow}
                search={search}
                isLoading={restaurantsLoading}
                error={restaurantsError}
                onCityChange={setCity}
                onCuisineChange={setCuisine}
                onDietChange={setDiet}
                onOpenNowChange={setOpenNow}
                onSearchChange={setSearch}
                onFindRestaurants={(override) => {
                  void searchRestaurantsNow(override);
                }}
                onResetFilters={resetRestaurantFilters}
                onRetry={() => {
                  void searchRestaurantsNow();
                }}
                onExploreRestaurant={(restaurant) => {
                  void openMenu(restaurant);
                }}
                onManagePreferences={() => {
                  handleNavigate("profile");
                }}
              />
            ) : (
              <>
                <div className="mb-3 flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      genieDrawerRef.current?.openGroupOrder(selectedRestaurant.id)
                    }
                    className="inline-flex items-center gap-1.5 rounded-full border border-border-control bg-surface px-3 py-1.5 text-xs font-semibold text-forest shadow-sm transition-colors hover:bg-canvas"
                  >
                    Start group order
                  </button>
                </div>
                <MenuView
                restaurant={selectedRestaurant}
                dishes={dishes}
                cart={cart}
                profileDiet={profileDiet}
                profileAllergens={profileAllergens}
                isLoading={menuLoading}
                error={menuError}
                busy={busy}
                pendingDishId={pendingDishId}
                pendingDishIds={pendingDishIds}
                isCartSyncing={isCartSyncing}
                onBack={() => {
                  menuRequestIdRef.current++;
                  setMenuError("");
                  setSelectedRestaurant(null);
                }}
                onRetry={() => {
                  void openMenu(selectedRestaurant);
                }}
                onManagePreferences={() => {
                  handleNavigate("profile");
                }}
                onAddDish={(dish) => {
                  void addDish(dish);
                }}
                onUpdateQuantity={(dishId, nextQuantity) => {
                  void updateQuantity(dishId, nextQuantity);
                }}
                onReviewCart={() => {
                  handleNavigate("cart");
                }}
                onOpenMobileCart={() => {
                  if (window.matchMedia("(max-width: 767px)").matches) {
                    setMobileCartOpen(true);
                  } else {
                    handleNavigate("cart");
                  }
                }}
                mobileCartOpen={mobileCartOpen}
              />
              </>
            )}
          </>
        )}

        {activeTab === "cart" && (
          <>
            {cart?.restaurantId && cart.itemCount > 0 && (
              <div className="mb-3 flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    genieDrawerRef.current?.openGroupOrder(cart.restaurantId ?? undefined)
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-border-control bg-surface px-3 py-1.5 text-xs font-semibold text-forest shadow-sm transition-colors hover:bg-canvas"
                >
                  Start group order
                </button>
              </div>
            )}
            <CartView
            cart={cart}
            cartError={cartError}
            isLoadingCart={cartLoading}
            pendingDishId={pendingDishId}
            pendingDishIds={pendingDishIds}
            isCartSyncing={isCartSyncing}
            addresses={addresses}
            selectedAddressId={selectedAddressId}
            restaurantCity={cartRestaurantCity || null}
            cityMismatch={cityMismatch}
            reviewStepOpen={cartReviewOpen}
            preview={preview}
            isCreatingPreview={previewLoading}
            isPlacingOrder={placingOrder}
            confirmDialogOpen={confirmOrderDialogOpen}
            onRetryLoadCart={() => {
              void loadCart();
            }}
            onExploreRestaurants={() => {
              handleNavigate("discover");
            }}
            onAddMoreItems={(restaurantId) => {
              const matchingRestaurant = restaurants.find(
                (item) => item.id === restaurantId
              );
              setCartReviewOpen(false);
              setActiveTab("discover");
              if (matchingRestaurant) {
                void openMenu(matchingRestaurant);
              } else {
                setSelectedRestaurant(null);
              }
            }}
            onUpdateQuantity={(dishId, nextQuantity) => {
              void updateQuantity(dishId, nextQuantity);
            }}
            onRemoveItem={(dishId) => {
              void removeDish(dishId);
            }}
            onSelectAddress={(addressId) => {
              selectDeliveryAddress(addressId);
            }}
            onManageAddresses={() => {
              openAccountAddresses();
            }}
            onOpenReview={() => {
              if (cityMismatch) {
                setError(
                  `This restaurant is in ${cartRestaurantCity}, but your selected address is in ${selectedAddress?.city}. Choose a matching address first.`
                );
                return;
              }
              setPreview(null);
              setConfirmOrderDialogOpen(false);
              setCartReviewOpen(true);
            }}
            onBackFromReview={() => {
              setCartReviewOpen(false);
            }}
            onCreatePreview={() => {
              void createOrderPreview();
            }}
            onBackFromPreview={() => {
              setConfirmOrderDialogOpen(false);
              setPreview(null);
              setCartReviewOpen(true);
            }}
            onOpenConfirmDialog={() => {
              setConfirmOrderDialogOpen(true);
            }}
            onCloseConfirmDialog={() => {
              if (!placingOrder) {
                setConfirmOrderDialogOpen(false);
              }
            }}
            onConfirmAndPlace={() => {
              void confirmAndPlaceOrder();
            }}
          />
          </>
        )}

        {activeTab === "profile" && (
          <AccountView
            key={accountFocusToken}
            initialSection={accountInitialSection}
            userEmail={user.email}
            fullName={profileFullName}
            profileDiet={profileDiet}
            profileAllergens={profileAllergens}
            budget={budget}
            profileCity={profileCity}
            cities={CITIES}
            allergens={ALLERGENS}
            addresses={addresses}
            selectedAddressId={selectedAddressId}
            showAddressForm={showAddressForm}
            addressLabel={addressLabel}
            addressLine={addressLine}
            addressCity={addressCity}
            addressState={addressState}
            postalCode={postalCode}
            latitude={latitude}
            longitude={longitude}
            ordersCount={orders.length}
            busy={busy}
            onProfileDietChange={setProfileDiet}
            onToggleAllergen={toggleAllergen}
            onBudgetChange={setBudget}
            onProfileCityChange={setProfileCity}
            onSaveProfile={saveProfile}
            onSelectAddress={(addressId) => {
              selectDeliveryAddress(addressId);
            }}
            onDeleteAddress={(id) => void deleteAddress(id)}
            onToggleAddressForm={setShowAddressForm}
            onAddressLabelChange={setAddressLabel}
            onAddressLineChange={setAddressLine}
            onAddressCityChange={(nextCity) => {
              setAddressCity(nextCity);
              const coords = CITY_DEFAULT_COORDS[nextCity];
              if (coords) {
                setLatitude(coords.lat);
                setLongitude(coords.lng);
              }
            }}
            onAddressStateChange={setAddressState}
            onPostalCodeChange={setPostalCode}
            onLatitudeChange={setLatitude}
            onLongitudeChange={setLongitude}
            onCreateAddress={createAddress}
            onOpenOrders={() => handleNavigate("orders")}
            onLogout={() => void logout()}
          />
        )}

        {activeTab === "orders" && (
          <OrdersView
            key={ordersFocusDetailsToken}
            orders={orders}
            activeOrder={activeOrder}
            tracking={tracking}
            ordersError={ordersError}
            trackingLoading={trackingLoading}
            trackingError={trackingError}
            reorderingOrderId={reorderingOrderId}
            busy={busy}
            initialViewMode={ordersFocusDetailsToken > 0 ? "details" : undefined}
            onRefreshOrders={() => void loadOrders()}
            onSelectOrder={(order) => {
              setTrackingError("");
              setActiveOrder(order);
            }}
            onTrackOrder={(orderId) => void trackOrder(orderId)}
            onReorderOrder={(order) => void handleReorderOrder(order)}
            onDiscoverRestaurants={() => setActiveTab("discover")}
          />
        )}

      <MobileCartSheet
        open={mobileCartOpen}
        onClose={() => setMobileCartOpen(false)}
        cart={cart}
        suggestions={
          selectedRestaurant && cart?.restaurantId === selectedRestaurant.id
            ? dishes
            : []
        }
        orderingClosed={
          Boolean(selectedRestaurant && !selectedRestaurant.is_open)
        }
        pendingDishId={pendingDishId}
        pendingDishIds={pendingDishIds}
        isSyncing={isCartSyncing}
        isCreatingPreview={previewLoading}
        onIncrement={(dishId, nextQty) => {
          void updateQuantity(dishId, nextQty);
        }}
        onDecrement={(dishId, nextQty) => {
          if (nextQty < 1) {
            void removeDish(dishId);
          } else {
            void updateQuantity(dishId, nextQty);
          }
        }}
        onAddDish={(dish) => {
          void addDish(dish);
        }}
        onBrowseMenu={() => {
          if (cart?.restaurantId) {
            const matching = restaurants.find(
              (item) => item.id === cart.restaurantId
            );
            setActiveTab("discover");
            if (matching) {
              void openMenu(matching);
            } else {
              setSelectedRestaurant(null);
            }
          } else {
            handleNavigate("discover");
          }
        }}
        onReviewOrder={() => {
          setPreview(null);
          setConfirmOrderDialogOpen(false);
          setCartReviewOpen(true);
          setActiveTab("cart");
        }}
      />

      <ReplaceCartDialog
        open={Boolean(replaceTarget)}
        currentRestaurantName={replaceTarget?.currentRestaurantName ?? ""}
        currentItemCount={replaceTarget?.currentItemCount ?? 0}
        targetRestaurantName={replaceTarget?.targetRestaurant.name ?? ""}
        onCancel={() => setReplaceTarget(null)}
        onConfirm={confirmReplaceCart}
      />

      <GenieDrawer
        drawerRef={genieDrawerRef}
        city={city}
        addresses={addresses}
        selectedAddressId={selectedAddressId}
        activeCart={
          cart &&
          cart.itemCount > 0 &&
          cart.restaurantId &&
          cart.restaurantName
            ? {
                restaurantId: cart.restaurantId,
                restaurantName: cart.restaurantName,
                restaurantCity: cartRestaurantCity || undefined,
                itemCount: cart.itemCount,
              }
            : undefined
        }
        onCartChanged={async () => {
          setPreview(null);
          await loadCart();
        }}
        onOrderPreviewReady={(nextPreview) => {
          setPreview(nextPreview);
          setActiveTab("cart");
        }}
        onOpenCheckout={() => {
          setActiveTab("cart");
        }}
        onManageAddresses={openAccountAddresses}
        onTrackOrder={async (orderId) => {
          setActiveOrder({ orderId, status: "PLACED" });
          setOrdersFocusDetailsToken((n) => n + 1);
          setActiveTab("orders");
          await trackOrder(orderId);
        }}
        onOrderCancelled={async () => {
          setTracking(null);
          await loadOrders();
        }}
      />
    </AppShell>
  );
}
