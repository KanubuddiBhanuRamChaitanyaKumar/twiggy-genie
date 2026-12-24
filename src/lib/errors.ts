export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly rawMessage: string;

  constructor(rawMessage: string, status: number, code?: string) {
    super(rawMessage);
    this.name = "ApiError";
    this.status = status;
    this.rawMessage = rawMessage;
    this.code = code ?? extractErrorCode(rawMessage);
  }
}

export const AUTH_CALLBACK_ERROR_MESSAGES: Record<string, string> = {
  missing_code:
    "Email confirmation link is incomplete or missing a verification code. Please use the latest link from your email or request a new one.",
  confirmation_failed:
    "We could not verify your email confirmation link. It may have expired or already been used. Please try signing in or request a new link.",
};

const KNOWN_ERROR_MESSAGES: Record<string, string> = {
  AUTHENTICATION_REQUIRED: "Please sign in to continue.",
  ACTIVE_CART_NOT_FOUND: "Your cart is currently empty.",
  CART_IS_EMPTY: "Your cart is empty. Add a dish before continuing.",
  CART_RESTAURANT_MISMATCH:
    "Your cart already contains items from another restaurant. Please complete or remove those items before adding dishes from a different restaurant.",
  CART_ITEM_NOT_FOUND: "That item is no longer in your cart.",
  DISH_NOT_IN_CART_RESTAURANT:
    "That dish does not belong to the restaurant in your cart.",
  DISH_NOT_IN_RESTAURANT:
    "That dish does not belong to the selected restaurant.",
  INVALID_QUANTITY: "Please choose a quantity between 1 and 50.",
  CART_REPLACE_FAILED:
    "Could not replace your cart right now. Your previous cart has been kept.",
  MAXIMUM_QUANTITY_EXCEEDED:
    "You can add up to 50 of the same dish per order.",
  RESTAURANT_CLOSED:
    "This restaurant is currently closed and is not accepting orders.",
  RESTAURANT_NOT_FOUND: "We could not find that restaurant.",
  DISH_NOT_FOUND: "We could not find that dish.",
  PRICE_CHANGED:
    "A dish price has changed since you added it. Please review your cart and try again.",
  DELIVERY_ADDRESS_NOT_FOUND:
    "The selected delivery address could not be found. Please choose another address.",
  ADDRESS_NOT_FOUND: "We could not find that delivery address.",
  ADDRESS_ID_REQUIRED: "Please select a delivery address first.",
  CONFIRMATION_ID_REQUIRED:
    "Order confirmation has expired or is missing. Please review your order again.",
  INVALID_CONFIRMATION_ID:
    "Order confirmation is invalid or expired. Please review your order again.",
  DISH_ID_REQUIRED: "Please specify a valid dish.",
  ORDER_NOT_FOUND: "We could not find that order.",
  PROFILE_NOT_FOUND:
    "Your food profile has not been set up yet. Please save your preferences in Profile.",
  DIET_VIOLATION:
    "This dish does not match your saved vegetarian preference.",
  JAIN_DIET_VIOLATION:
    "This dish is not marked as Jain-friendly for your saved dietary preference.",
  ALLERGEN_VIOLATION:
    "This dish contains one or more allergens listed in your food profile.",
  APPROVAL_FAILED:
    "Could not approve your order preview. It may have expired. Please review your order again.",
  ORDER_PLACEMENT_FAILED:
    "Could not place your order. Please review your order and try again.",
  ORDER_PREVIEW_FAILED:
    "Could not prepare your order preview. Please try again.",
  ORDER_TRACKING_FAILED:
    "Could not load order tracking right now. Please try again.",
  ORDER_CANCELLATION_FAILED:
    "Could not cancel this order. It may no longer be eligible for cancellation.",
  USER_APPROVAL_REQUIRED:
    "Explicit human approval in Twiggy Genie is required before completing this action.",
  ORDER_CANCELLATION_APPROVAL_UNAVAILABLE:
    "Order cancellation approval is currently unavailable. Please try again later.",
  APPROVAL_NOT_FOUND:
    "We could not verify that cancellation approval. Please request a new approval.",
  APPROVAL_ORDER_MISMATCH:
    "That approval does not match the selected order. Please approve the order again.",
  APPROVAL_ALREADY_USED:
    "That cancellation approval has already been used.",
  APPROVAL_EXPIRED:
    "That cancellation approval has expired. Please approve the cancellation again.",
  ORDER_NOT_CANCELLABLE:
    "This order can no longer be cancelled.",
  INVALID_ORDER_ID: "Please specify a valid order ID.",
  INVALID_CANCELLATION_REASON:
    "Cancellation reason must be 250 characters or fewer.",
  INVALID_CANCEL_REQUEST: "Please submit a valid cancellation request.",
  ORDER_HISTORY_FAILED:
    "Could not load your orders right now. Please try again.",
  CART_LOOKUP_FAILED: "Could not load your cart right now. Please try again.",
  RESTAURANT_SEARCH_FAILED:
    "Could not load restaurants right now. Please try again.",
  MENU_LOOKUP_FAILED: "Could not load this menu right now. Please try again.",
  LOGOUT_FAILED: "Could not sign you out. Please try again.",
  INVALID_GENIE_REQUEST: "Please enter a valid message for Twiggy Genie.",
  GENIE_NOT_CONFIGURED:
    "Twiggy Genie AI is not configured yet. Add GEMINI_API_KEY in .env.local and restart the server.",
  GENIE_RATE_LIMITED:
    "Twiggy Genie is temporarily busy due to rate limits. Please try again shortly.",
  GENIE_TIMEOUT:
    "Twiggy Genie took too long to respond. Please try a shorter request.",
  GENIE_PROVIDER_AUTH_FAILED:
    "Could not authenticate with Gemini. Please check GEMINI_API_KEY configuration.",
  GENIE_PROVIDER_ERROR:
    "Twiggy Genie could not reach the AI service right now. Please try again.",
};

export function extractErrorCode(rawMessage: string): string {
  const trimmed = rawMessage.trim();
  if (!trimmed) return "";

  const prefixMatch = trimmed.match(/^([A-Z][A-Z0-9_]+)(?::|\s|$)/);
  return prefixMatch ? prefixMatch[1] : "";
}

export function isExpectedErrorCode(error: unknown, code: string): boolean {
  if (error instanceof ApiError) {
    return error.code === code || error.rawMessage.includes(code);
  }
  if (error instanceof Error) {
    return (
      extractErrorCode(error.message) === code || error.message.includes(code)
    );
  }
  return false;
}

function getAllergenDetail(rawMessage: string): string | null {
  const match = rawMessage.match(
    /contains restricted allergen\(s\):\s*([^.]+)/i
  );
  return match ? match[1].trim() : null;
}

export function formatUserError(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (error instanceof TypeError && /fetch/i.test(error.message)) {
    return "Network error. Please check your connection and try again.";
  }

  const rawMessage =
    error instanceof ApiError
      ? error.rawMessage
      : error instanceof Error
        ? error.message
        : "";

  const code =
    error instanceof ApiError ? error.code : extractErrorCode(rawMessage);

  if (code === "ALLERGEN_VIOLATION") {
    const allergens = getAllergenDetail(rawMessage);
    if (allergens) {
      return `This dish contains restricted allergen(s): ${allergens}.`;
    }
    return KNOWN_ERROR_MESSAGES.ALLERGEN_VIOLATION;
  }

  if (code === "LOGIN_FAILED") {
    if (/invalid login credentials/i.test(rawMessage)) {
      return "Incorrect email or password. Please try again.";
    }
    if (/email not confirmed/i.test(rawMessage)) {
      return "Please confirm your email address before signing in.";
    }
    return "Could not sign in. Please check your credentials and try again.";
  }

  if (code === "SIGNUP_FAILED") {
    if (/already registered/i.test(rawMessage)) {
      return "An account with this email already exists. Try signing in instead.";
    }
    return "Could not create your account. Please check your details and try again.";
  }

  if (code && KNOWN_ERROR_MESSAGES[code]) {
    return KNOWN_ERROR_MESSAGES[code];
  }

  // Handle wrapped service messages that contain known error codes inside text.
  for (const [knownCode, friendlyMessage] of Object.entries(
    KNOWN_ERROR_MESSAGES
  )) {
    if (rawMessage.includes(knownCode)) {
      return friendlyMessage;
    }
  }

  return fallback;
}
