import type { Address } from "@/types/checkout";

export function getSelectedAddressStorageKey(userId: string): string {
  return `twiggy-genie:selected-address:${userId}`;
}

export function readStoredSelectedAddressId(userId: string | null | undefined): string {
  if (!userId || typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(getSelectedAddressStorageKey(userId)) ?? "";
  } catch {
    return "";
  }
}

export function writeStoredSelectedAddressId(
  userId: string | null | undefined,
  addressId: string
): void {
  if (!userId || typeof window === "undefined") return;
  try {
    const key = getSelectedAddressStorageKey(userId);
    if (addressId) {
      window.localStorage.setItem(key, addressId);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

/**
 * Resolves the authoritative selected address strictly without silent fallback:
 * - If `selectedAddressId` is explicitly non-empty and not present in `addresses`,
 *   returns `null` (never substitutes the default or first address).
 * - Only when `selectedAddressId` is empty returns the default (or first) address.
 */
export function resolveSelectedAddress(
  addresses: readonly Address[],
  selectedAddressId: string
): Address | null {
  if (addresses.length === 0) return null;
  const trimmed = selectedAddressId.trim();
  if (trimmed) {
    return addresses.find((addr) => addr.id === trimmed) ?? null;
  }
  return addresses.find((addr) => addr.is_default) ?? addresses[0] ?? null;
}

/**
 * Computes the next `selectedAddressId` after reloading saved addresses from the server.
 * Preserves the user's explicit selection across reloads, profile saves, and unrelated
 * address deletions. Never silently falls back to another address if an explicit ID
 * no longer exists (returns `""` so the user can choose explicitly).
 */
export function getNextSelectedAddressId(params: {
  addresses: readonly Address[];
  preferredAddressId?: string;
  currentSelectedAddressId?: string;
  storedSelectedAddressId?: string;
}): string {
  const { addresses, preferredAddressId, currentSelectedAddressId, storedSelectedAddressId } =
    params;

  if (addresses.length === 0) return "";

  const ids = new Set(addresses.map((a) => a.id));

  const preferred = preferredAddressId?.trim() ?? "";
  if (preferred && ids.has(preferred)) {
    return preferred;
  }

  const explicit =
    currentSelectedAddressId?.trim() || storedSelectedAddressId?.trim() || "";
  if (explicit) {
    return ids.has(explicit) ? explicit : "";
  }

  const defaultAddr = addresses.find((a) => a.is_default);
  return defaultAddr?.id ?? addresses[0]?.id ?? "";
}
