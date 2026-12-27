
import "server-only";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

const KNOWN_CONFIRMATION_APPROVAL_ERRORS = [
  "AUTHENTICATION_REQUIRED",
  "CONFIRMATION_NOT_FOUND",
  "CONFIRMATION_EXPIRED",
  "CONFIRMATION_ALREADY_USED",
  "INVALID_CONFIRMATION_ID",
] as const;

const KNOWN_CANCELLATION_APPROVAL_ERRORS = [
  "AUTHENTICATION_REQUIRED",
  "ORDER_ID_REQUIRED",
  "ORDER_NOT_FOUND",
  "ORDER_NOT_CANCELLABLE",
] as const;

function mapKnownRpcError(
  rawMessage: string,
  knownCodes: readonly string[],
  fallback: string
): string {
  for (const code of knownCodes) {
    if (
      rawMessage === code ||
      rawMessage.startsWith(`${code}:`) ||
      rawMessage.startsWith(`${code} `)
    ) {
      return code;
    }
  }
  return fallback;
}

function isMissingRpcError(code: string, message: string): boolean {
  return (
    code === "PGRST202" ||
    code === "42883" ||
    message.includes("Could not find the function")
  );
}

export async function approveOrderConfirmation(
  userId: string,
  confirmationId: string
) {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const idCheck = z.string().uuid().safeParse(confirmationId);
  if (!idCheck.success) {
    throw new Error("INVALID_CONFIRMATION_ID");
  }

  const admin = getSupabaseAdmin();

  // Verify the confirmation belongs to this user, is unconsumed/unexpired, and
  // still matches the user's live active cart items before approving.
  if (typeof admin.from === "function") {
    const { data: confRow, error: confErr } = await admin
      .from("order_confirmations")
      .select("id, user_id, cart_id, snapshot, expires_at, consumed_at")
      .eq("id", idCheck.data)
      .eq("user_id", userId)
      .maybeSingle();

    if (confErr) {
      throw new Error("APPROVAL_FAILED");
    }
    if (!confRow) {
      throw new Error("CONFIRMATION_NOT_FOUND");
    }
    if (confRow.consumed_at) {
      throw new Error("CONFIRMATION_ALREADY_USED");
    }
    if (
      !confRow.expires_at ||
      new Date(String(confRow.expires_at)).getTime() <= Date.now()
    ) {
      throw new Error("CONFIRMATION_EXPIRED");
    }

    const snapshotItems = Array.isArray(
      (confRow.snapshot as { items?: unknown } | null)?.items
    )
      ? ((confRow.snapshot as { items: Array<{ dishId?: string; quantity?: number; unitPrice?: number }> }).items)
      : null;

    // Fetch active cart and live cart items in parallel (saves 1 DB round trip).
    const [{ data: activeCart }, liveItemsResult] = await Promise.all([
      admin
        .from("carts")
        .select("id, restaurant_id, status")
        .eq("id", confRow.cart_id)
        .eq("user_id", userId)
        .eq("status", "active")
        .maybeSingle(),
      snapshotItems
        ? admin
            .from("cart_items")
            .select("dish_id, quantity, unit_price")
            .eq("cart_id", confRow.cart_id)
        : Promise.resolve({ data: null }),
    ]);

    if (!activeCart) {
      throw new Error("CONFIRMATION_EXPIRED");
    }

    const snapshotRestaurantId = (
      confRow.snapshot as { restaurant_id?: unknown } | null
    )?.restaurant_id;
    if (
      typeof snapshotRestaurantId === "string" &&
      activeCart.restaurant_id &&
      snapshotRestaurantId !== activeCart.restaurant_id
    ) {
      throw new Error("CONFIRMATION_EXPIRED");
    }

    if (snapshotItems) {
      const liveItems = liveItemsResult.data;

      const normalize = (
        rows: Array<{ dishId: string; quantity: number; unitPrice: number }>
      ) =>
        rows
          .map((r) => `${r.dishId}:${Number(r.quantity)}:${Number(r.unitPrice)}`)
          .sort()
          .join("|");

      const expectedSig = normalize(
        snapshotItems.map((i) => ({
          dishId: String(i.dishId ?? ""),
          quantity: Number(i.quantity ?? 0),
          unitPrice: Number(i.unitPrice ?? 0),
        }))
      );
      const actualSig = normalize(
        (liveItems ?? []).map((i) => ({
          dishId: String(i.dish_id ?? ""),
          quantity: Number(i.quantity ?? 0),
          unitPrice: Number(i.unit_price ?? 0),
        }))
      );

      if (expectedSig !== actualSig) {
        throw new Error("CONFIRMATION_EXPIRED");
      }
    }
  }

  const { data, error } = await admin.rpc(
    "approve_order_confirmation",
    {
      p_user_id: userId,
      p_confirmation_id: idCheck.data,
    }
  );

  if (error) {
    if (isMissingRpcError(error.code ?? "", error.message)) {
      throw new Error("APPROVAL_FAILED");
    }
    throw new Error(
      mapKnownRpcError(
        error.message,
        KNOWN_CONFIRMATION_APPROVAL_ERRORS,
        "APPROVAL_FAILED"
      )
    );
  }

  return {
    confirmationId: idCheck.data,
    approvedAt: data,
  };
}

/**
 * Create a short-lived, single-use human-approved cancellation token for an
 * eligible order owned by the authenticated user.
 */
export async function approveOrderCancellation(
  userId: string,
  orderId: string,
  reason?: string
): Promise<{ approvalId: string; orderId: string; expiresAt: string }> {
  if (!userId) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }

  const idCheck = z.string().uuid().safeParse(orderId);
  if (!idCheck.success) {
    throw new Error("INVALID_ORDER_ID");
  }

  const { data, error } = await getSupabaseAdmin().rpc(
    "approve_order_cancellation",
    {
      p_user_id: userId,
      p_order_id: idCheck.data,
      p_reason: reason?.trim() || null,
    }
  );

  if (error) {
    if (isMissingRpcError(error.code ?? "", error.message)) {
      throw new Error("ORDER_CANCELLATION_APPROVAL_UNAVAILABLE");
    }
    throw new Error(
      mapKnownRpcError(
        error.message,
        KNOWN_CANCELLATION_APPROVAL_ERRORS,
        "CANCELLATION_APPROVAL_FAILED"
      )
    );
  }

  if (
    !data ||
    typeof data !== "object" ||
    !("approvalId" in data) ||
    !("orderId" in data) ||
    !("expiresAt" in data)
  ) {
    throw new Error("CANCELLATION_APPROVAL_FAILED");
  }

  return data as { approvalId: string; orderId: string; expiresAt: string };
}
