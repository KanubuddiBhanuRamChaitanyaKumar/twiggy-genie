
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

  const { data, error } = await getSupabaseAdmin().rpc(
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
