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
  recovery_failed:
    "This password reset link is invalid or has expired. Please request a new reset link.",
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
  CART_UPDATE_FAILED: "Could not update your cart right now. Please try again.",
  CART_REMOVE_FAILED:
    "Could not remove that item from your cart right now. Please try again.",
  CART_CONTAINS_UNAVAILABLE_DISH:
    "One or more items in your cart are no longer available. Please review your cart.",
  ADD_TO_CART_FAILED: "Could not add this dish to your cart right now. Please try again.",
  INVALID_DISH_PRICE:
    "This dish price could not be verified right now. Please try again later.",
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
  DELIVERY_CITY_MISMATCH:
    "Your selected delivery address is in a different city than this restaurant. Please choose an address in the same city.",
  ADDRESS_NOT_FOUND: "We could not find that delivery address.",
  INVALID_ADDRESS_ID: "Please specify a valid delivery address.",
  ADDRESS_ID_REQUIRED: "Please select a delivery address first.",
  ADDRESS_CREATE_FAILED: "Could not save your delivery address. Please try again.",
  ADDRESS_LOOKUP_FAILED: "Could not load your delivery addresses. Please try again.",
  ADDRESS_DELETE_FAILED: "Could not remove that address. Please try again.",
  CONFIRMATION_ID_REQUIRED:
    "Order confirmation has expired or is missing. Please review your order again.",
  INVALID_CONFIRMATION_ID:
    "Order confirmation is invalid or expired. Please review your order again.",
  CONFIRMATION_NOT_FOUND:
    "Order confirmation could not be found. Please review your order again.",
  CONFIRMATION_EXPIRED:
    "This order preview has expired. Please review your order again.",
  CONFIRMATION_ALREADY_USED:
    "This order confirmation has already been used.",
  DISH_ID_REQUIRED: "Please specify a valid dish.",
  ORDER_NOT_FOUND: "We could not find that order.",
  PROFILE_NOT_FOUND:
    "Your food profile has not been set up yet. Please save your preferences in Profile.",
  PROFILE_LOOKUP_FAILED:
    "Could not load your food preferences right now. Please try again.",
  PROFILE_UPDATE_FAILED:
    "Could not save your food preferences right now. Please try again.",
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
  CANCELLATION_APPROVAL_FAILED:
    "Could not create a cancellation approval right now. Please try again.",
  ORDER_ITEMS_LOOKUP_FAILED:
    "Could not load items for this order right now. Please try again.",
  INVALID_REQUEST: "Please check your input and try again.",
  DISH_LOOKUP_FAILED: "Could not load dish details right now. Please try again.",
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
  PASSWORD_RESET_RATE_LIMITED:
    "Too many password reset requests. Please wait a few minutes and try again.",
  PASSWORD_RESET_EMAIL_UNAVAILABLE:
    "Password reset email delivery is temporarily unavailable. Please try again later.",
  PASSWORD_RESET_NETWORK_ERROR:
    "Network error while requesting a password reset. Please check your connection and try again.",
  PASSWORD_RESET_FAILED:
    "Could not process your password reset request right now. Please try again.",
  INVALID_RECOVERY_SESSION:
    "Your password reset link is invalid or has expired. Please request a new reset link.",
  PASSWORD_MISMATCH: "New password and confirm password must match.",
  WEAK_PASSWORD: "Password must be at least 8 characters long.",
  SAME_PASSWORD:
    "Please choose a new password that is different from your previous password.",
  INVALID_GENIE_REQUEST: "Please enter a valid message for Twiggy Genie.",
  GENIE_NOT_CONFIGURED:
    "Twiggy Genie AI is not configured right now. Please try again later.",
  GENIE_RATE_LIMITED:
    "Twiggy Genie is temporarily busy due to rate limits. Please try again shortly.",
  GENIE_RATE_LIMIT_UNAVAILABLE:
    "Twiggy Genie rate limiting is temporarily unavailable. Please try again shortly.",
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
