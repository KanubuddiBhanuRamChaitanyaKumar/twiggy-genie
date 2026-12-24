
import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function approveOrderConfirmation(
  userId: string,
  confirmationId: string
) {
  const { data, error } = await getSupabaseAdmin().rpc(
    "approve_order_confirmation",
    {
      p_user_id: userId,
      p_confirmation_id: confirmationId,
    }
  );

  if (error) {
    throw new Error(error.message);
  }

  return {
    confirmationId,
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

  const { data, error } = await getSupabaseAdmin().rpc(
    "approve_order_cancellation",
    {
      p_user_id: userId,
      p_order_id: orderId,
      p_reason: reason?.trim() || null,
    }
  );

  if (error) {
    const code = error.code ?? "";
    if (
      code === "PGRST202" ||
      code === "42883" ||
      error.message.includes("Could not find the function")
    ) {
      throw new Error("ORDER_CANCELLATION_APPROVAL_UNAVAILABLE");
    }
    throw new Error(error.message);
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
