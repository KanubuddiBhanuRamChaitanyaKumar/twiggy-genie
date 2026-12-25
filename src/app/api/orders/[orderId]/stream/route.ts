import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/domain/auth.service";
import { trackOrder } from "@/lib/domain/order.service";

interface RouteContext {
  params: Promise<{ orderId: string }>;
}

const TERMINAL_STATUSES = new Set(["DELIVERED", "CANCELLED"]);
const POLL_INTERVAL_MS = 5000;
const MAX_STREAM_DURATION_MS = 55_000;

/**
 * Authenticated Server-Sent Events (SSE) stream for live order status updates.
 * Reads real persisted order state from Supabase strictly scoped to the signed-in
 * owner, closes gracefully on abort or terminal status, and caps stream lifetime
 * below serverless execution limits so EventSource reconnects automatically.
 */
export async function GET(request: Request, context: RouteContext) {
  let userId: string;
  let orderId: string;
  let initial: Awaited<ReturnType<typeof trackOrder>>;

  try {
    const user = await requireUser();
    userId = user.id;
    const rawParams = await context.params;
    const idCheck = z.string().uuid().safeParse(rawParams.orderId);
    if (!idCheck.success) {
      return NextResponse.json(
        { success: false, error: "INVALID_ORDER_ID" },
        { status: 400 }
      );
    }
    orderId = idCheck.data;
    initial = await trackOrder(userId, orderId);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "ORDER_TRACKING_FAILED";
    if (message === "AUTHENTICATION_REQUIRED") {
      return NextResponse.json(
        { success: false, error: "AUTHENTICATION_REQUIRED" },
        { status: 401 }
      );
    }
    if (message === "ORDER_NOT_FOUND") {
      return NextResponse.json(
        { success: false, error: "ORDER_NOT_FOUND" },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { success: false, error: "ORDER_TRACKING_FAILED" },
      { status: 500 }
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let lastStatus = "";
      let lastEventCount = -1;
      let timer: ReturnType<typeof setInterval> | null = null;
      let maxTimer: ReturnType<typeof setTimeout> | null = null;

      const close = () => {
        if (closed) return;
        closed = true;
        if (timer) clearInterval(timer);
        if (maxTimer) clearTimeout(maxTimer);
        try {
          controller.close();
        } catch {
          // Already closed
        }
      };

      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          close();
        }
      };

      const emitSnapshot = (snap: Awaited<ReturnType<typeof trackOrder>>) => {
        const status = String(snap.order.status ?? "");
        const eventCount = Array.isArray(snap.events) ? snap.events.length : 0;
        if (status !== lastStatus || eventCount !== lastEventCount) {
          lastStatus = status;
          lastEventCount = eventCount;
          send("status", {
            orderId: snap.order.id,
            status,
            estimatedDelivery: snap.order.estimated_delivery ?? null,
            events: snap.events,
            terminal: TERMINAL_STATUSES.has(status.toUpperCase()),
            checkedAt: new Date().toISOString(),
          });
        }
        if (TERMINAL_STATUSES.has(status.toUpperCase())) {
          send("done", { orderId: snap.order.id, status });
          close();
        }
      };

      request.signal.addEventListener("abort", close, { once: true });

      // Emit initial verified persisted snapshot immediately.
      emitSnapshot(initial);
      if (closed) return;

      timer = setInterval(() => {
        void trackOrder(userId, orderId)
          .then((snap) => emitSnapshot(snap))
          .catch(() => {
            send("error", { error: "ORDER_TRACKING_FAILED" });
            close();
          });
      }, POLL_INTERVAL_MS);

      maxTimer = setTimeout(() => {
        send("reconnect", { orderId });
        close();
      }, MAX_STREAM_DURATION_MS);
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
