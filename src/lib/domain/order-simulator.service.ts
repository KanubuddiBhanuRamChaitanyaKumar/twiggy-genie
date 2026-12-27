import "server-only";

import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const ADVANCEABLE_STATUSES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
] as const;

export type AdvanceableOrderStatus = (typeof ADVANCEABLE_STATUSES)[number];

export const TERMINAL_ORDER_STATUSES = new Set(["DELIVERED", "CANCELLED"]);

export const NEXT_ORDER_STATUS: Record<AdvanceableOrderStatus, string> = {
  PLACED: "ACCEPTED",
  ACCEPTED: "PREPARING",
  PREPARING: "OUT_FOR_DELIVERY",
  OUT_FOR_DELIVERY: "DELIVERED",
};

function readStageSeconds(envName: string, fallback: number): number {
  const raw = process.env[envName];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 86_400) {
    return fallback;
  }
  return parsed;
}

export function getLifecycleStageDurationsMs(): Record<
  AdvanceableOrderStatus,
  number
> {
  return {
    PLACED: readStageSeconds("ORDER_STAGE_ACCEPTED_SECONDS", 30) * 1000,
    ACCEPTED: readStageSeconds("ORDER_STAGE_PREPARING_SECONDS", 60) * 1000,
    PREPARING:
      readStageSeconds("ORDER_STAGE_OUT_FOR_DELIVERY_SECONDS", 90) * 1000,
    OUT_FOR_DELIVERY:
      readStageSeconds("ORDER_STAGE_DELIVERED_SECONDS", 90) * 1000,
  };
}

export interface AdvanceCheckResult {
  orderId: string;
  previousStatus: string | null;
  status: string;
  advanced: boolean;
  reason?:
    | "ORDER_NOT_FOUND"
    | "TERMINAL_STATUS"
    | "INELIGIBLE_STATUS"
    | "NOT_DUE"
    | "CONCURRENT_CLAIM"
    | "RACE_CANCELLED_OR_TERMINAL";
}

export interface SweepResult {
  checked: number;
  advanced: number;
  skipped: number;
  errors: number;
  transitions: Array<{
    orderId: string;
    from: string;
    to: string;
  }>;
}

export function isEligibleOrderStatus(
  status: string
): status is AdvanceableOrderStatus {
  return Object.prototype.hasOwnProperty.call(
    NEXT_ORDER_STATUS,
    status.toUpperCase()
  );
}

/**
 * Atomically checks whether an order is due for its next lifecycle transition
 * (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) and advances
 * it by at most ONE step.
 *
 * Concurrency & duplicate-execution safety:
 * - Uses an optimistic compare-and-swap update on `(id, status, updated_at)`
 *   so only ONE concurrent caller claims the transition before invoking the
 *   atomic PostgreSQL RPC `advance_order_status_atomic`.
 * - Terminal orders (`DELIVERED`, `CANCELLED`) are never modified.
 * - Server-only: never expose directly as an unauthenticated API or MCP tool.
 */
export async function advanceOrderIfDue(
  orderId: string,
  options?: {
    nowMs?: number;
    stageDurationsMs?: Record<AdvanceableOrderStatus, number>;
    knownOrder?: { id: string; status: string; updated_at: string };
  }
): Promise<AdvanceCheckResult> {
  const parsedOrderId = z.string().uuid().safeParse(orderId);
  if (!parsedOrderId.success) {
    throw new Error("INVALID_ORDER_ID");
  }

  const supabase = getSupabaseAdmin();
  const nowMs = options?.nowMs ?? Date.now();
  const durations = options?.stageDurationsMs ?? getLifecycleStageDurationsMs();

  let order: { id: string; status: string; updated_at: string } | null = null;
  if (options?.knownOrder && options.knownOrder.id === parsedOrderId.data) {
    order = options.knownOrder;
  } else {
    const { data, error: lookupError } = await supabase
      .from("orders")
      .select("id, status, updated_at")
      .eq("id", parsedOrderId.data)
      .maybeSingle();

    if (lookupError) {
      throw new Error("ORDER_STATUS_LOOKUP_FAILED");
    }
    order = data;
  }

  if (!order) {
    return {
      orderId: parsedOrderId.data,
      previousStatus: null,
      status: "",
      advanced: false,
      reason: "ORDER_NOT_FOUND",
    };
  }

  const currentStatus = String(order.status ?? "").toUpperCase();

  if (TERMINAL_ORDER_STATUSES.has(currentStatus)) {
    return {
      orderId: parsedOrderId.data,
      previousStatus: currentStatus,
      status: currentStatus,
      advanced: false,
      reason: "TERMINAL_STATUS",
    };
  }

  if (!isEligibleOrderStatus(currentStatus)) {
    return {
      orderId: parsedOrderId.data,
      previousStatus: currentStatus,
      status: currentStatus,
      advanced: false,
      reason: "INELIGIBLE_STATUS",
    };
  }

  const updatedAtMs = Date.parse(String(order.updated_at ?? ""));
  const thresholdMs = durations[currentStatus];
  if (
    Number.isNaN(updatedAtMs) ||
    nowMs - updatedAtMs < thresholdMs
  ) {
    return {
      orderId: parsedOrderId.data,
      previousStatus: currentStatus,
      status: currentStatus,
      advanced: false,
      reason: "NOT_DUE",
    };
  }

  // Optimistic CAS claim: prevents duplicate scheduler/poll executions from
  // double-advancing the same order through two steps in one tick.
  const claimTimestamp = new Date(Math.max(nowMs, updatedAtMs + 1)).toISOString();
  const { data: claimed, error: claimError } = await supabase
    .from("orders")
    .update({ updated_at: claimTimestamp })
    .eq("id", parsedOrderId.data)
    .eq("status", order.status)
    .eq("updated_at", order.updated_at)
    .select("id")
    .maybeSingle();

  if (claimError) {
    throw new Error("ORDER_STATUS_CLAIM_FAILED");
  }

  if (!claimed) {
    return {
      orderId: parsedOrderId.data,
      previousStatus: currentStatus,
      status: currentStatus,
      advanced: false,
      reason: "CONCURRENT_CLAIM",
    };
  }

  const { data: nextStatus, error: rpcError } = await supabase.rpc(
    "advance_order_status_atomic",
    {
      p_order_id: parsedOrderId.data,
    }
  );

  if (rpcError) {
    const message = rpcError.message ?? "";
    if (message.includes("ORDER_CANNOT_ADVANCE_FROM_CURRENT_STATUS")) {
      return {
        orderId: parsedOrderId.data,
        previousStatus: currentStatus,
        status: currentStatus,
        advanced: false,
        reason: "RACE_CANCELLED_OR_TERMINAL",
      };
    }
    throw new Error("ORDER_STATUS_UPDATE_FAILED");
  }

  return {
    orderId: parsedOrderId.data,
    previousStatus: currentStatus,
    status: String(nextStatus ?? NEXT_ORDER_STATUS[currentStatus]),
    advanced: true,
  };
}

/**
 * Sweeps eligible non-terminal orders and advances any order whose stage
 * timer has elapsed by exactly one lifecycle step.
 */
export async function advanceDueOrders(options?: {
  limit?: number;
  nowMs?: number;
  stageDurationsMs?: Record<AdvanceableOrderStatus, number>;
}): Promise<SweepResult> {
  const supabase = getSupabaseAdmin();
  const limit = Math.min(200, Math.max(1, options?.limit ?? 50));

  const { data: activeOrders, error } = await supabase
    .from("orders")
    .select("id")
    .in("status", [...ADVANCEABLE_STATUSES])
    .order("updated_at", { ascending: true })
    .limit(limit);

  if (error) {
    throw new Error("ORDER_SWEEP_LOOKUP_FAILED");
  }

  const rows = activeOrders ?? [];
  const result: SweepResult = {
    checked: rows.length,
    advanced: 0,
    skipped: 0,
    errors: 0,
    transitions: [],
  };

  for (const row of rows) {
    try {
      const step = await advanceOrderIfDue(String(row.id), {
        nowMs: options?.nowMs,
        stageDurationsMs: options?.stageDurationsMs,
      });
      if (step.advanced && step.previousStatus) {
        result.advanced += 1;
        result.transitions.push({
          orderId: step.orderId,
          from: step.previousStatus,
          to: step.status,
        });
      } else {
        result.skipped += 1;
      }
    } catch {
      result.errors += 1;
    }
  }

  return result;
}
