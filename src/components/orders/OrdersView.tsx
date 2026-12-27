"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Copy,
  Loader2,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Store,
} from "lucide-react";
import { Badge, Button, EmptyState, ErrorState, cn } from "@/components/ui";
import { getRestaurantImage, getRestaurantImageAlt } from "@/lib/restaurant-images";
import { formatCurrency, formatDateTime, formatStatusLabel } from "@/lib/format";
import { ActiveOrderHero } from "./ActiveOrderHero";
import { DeliveryTracker } from "./DeliveryTracker";
import { OrderActivity } from "./OrderActivity";
import { OrderItemsCard, type OrderItemSummary } from "./OrderItemsCard";
import { OrderSummaryCards } from "./OrderSummaryCards";
import { copyToClipboard, isActiveOrderStatus } from "./orders-helpers";

const RISE = "motion-safe:animate-[twiggy-rise_0.4s_ease-out_backwards]";

export type ActiveOrderSummary = {
  orderId: string;
  status: string;
};

export type { OrderItemSummary };

export type OrderHistoryItem = {
  id: string;
  restaurant_id: string;
  restaurant_name?: string | null;
  restaurant_city?: string | null;
  restaurant_cuisine?: string | null;
  restaurant_is_open?: boolean | null;
  status: string;
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  estimated_delivery: string | null;
  delivered_at?: string | null;
  created_at: string;
  updated_at: string;
  items?: OrderItemSummary[];
};

export type OrderTrackingData = {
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
  items?: OrderItemSummary[];
};

export interface OrdersViewProps {
  orders?: OrderHistoryItem[];
  activeOrder: ActiveOrderSummary | null;
  tracking: OrderTrackingData | null;
  ordersError: string;
  trackingLoading?: boolean;
  trackingError?: string;
  reorderingOrderId?: string | null;
  busy: boolean;
  initialViewMode?: "history" | "details";
  onRefreshOrders: () => void;
  onSelectOrder?: (order: { orderId: string; status: string }) => void;
  onTrackOrder: (orderId: string) => void;
  onReorderOrder?: (order: OrderHistoryItem) => void;
  onDiscoverRestaurants: () => void;
}

function getStatusBadgeTone(status: string): "success" | "warning" | "danger" | "neutral" {
  const upper = status.toUpperCase();
  if (upper === "CANCELLED") return "danger";
  if (upper === "PREPARING") return "warning";
  if (upper === "DELIVERED" || upper === "ACCEPTED" || upper === "CONFIRMED" || upper === "OUT_FOR_DELIVERY" || upper === "PLACED") {
    return "success";
  }
  return "neutral";
}

function OrderThumb({ order }: { order: OrderHistoryItem }) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = getRestaurantImage({
    id: order.restaurant_id,
    cuisine: order.restaurant_cuisine ?? undefined,
  });

  if (src && !imgFailed) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={src}
        alt={getRestaurantImageAlt({
          id: order.restaurant_id,
          name: order.restaurant_name ?? `Restaurant ${order.restaurant_id}`,
          cuisine: order.restaurant_cuisine ?? "Indian",
        })}
        loading="lazy"
        onError={() => setImgFailed(true)}
        className="size-12 shrink-0 rounded-[12px] border border-border-subtle object-cover md:size-14"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex size-12 shrink-0 items-center justify-center rounded-[12px] border border-border-subtle bg-subtle text-forest md:size-14"
    >
      <Store className="size-5" strokeWidth={1.8} />
    </span>
  );
}

function OrderHistoryCard({
  order,
  isSelected,
  isReordering,
  onView,
  onReorder,
}: {
  order: OrderHistoryItem;
  isSelected: boolean;
  isReordering: boolean;
  onView: () => void;
  onReorder?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const active = isActiveOrderStatus(order.status);
  const items = order.items ?? [];
  const itemsSummary =
    items.length > 0
      ? items.map((i) => `${i.quantity}× ${i.dish_name}`).join(", ")
      : "Open details to view ordered items";
  const shortId = order.id.slice(0, 8);

  async function handleCopy() {
    const ok = await copyToClipboard(order.id);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <article
      className={cn(
        "rounded-[16px] border bg-surface p-3.5 shadow-card transition-colors md:p-5",
        isSelected ? "border-forest/50" : "border-border-subtle"
      )}
    >
      <div className="flex items-start gap-3">
        <OrderThumb order={order} />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate font-heading text-[15px] font-bold leading-snug text-charcoal md:text-base">
                {order.restaurant_name || `Restaurant ${order.restaurant_id}`}
              </h3>
              {order.restaurant_city ? (
                <p className="text-xs text-secondary">{order.restaurant_city}</p>
              ) : null}
            </div>
            <Badge tone={getStatusBadgeTone(order.status)}>
              {formatStatusLabel(order.status)}
            </Badge>
          </div>

          <p className="mt-2 line-clamp-2 text-[12.5px] leading-snug text-charcoal">
            {itemsSummary}
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-secondary">
            <span>{formatDateTime(order.created_at)}</span>
            <span className="font-semibold tabular-nums text-charcoal">
              {formatCurrency(order.total_amount)}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={`Copy order ID ${order.id}`}
          className="inline-flex min-h-9 items-center gap-1 rounded-[8px] px-1.5 text-[11px] font-medium text-secondary hover:bg-subtle hover:text-charcoal"
        >
          {copied ? (
            <Check className="size-3.5 text-forest" aria-hidden="true" />
          ) : (
            <Copy className="size-3.5" aria-hidden="true" />
          )}
          <span className="tabular-nums">#{shortId}</span>
        </button>

        <div className="flex items-center gap-2">
          {!active && onReorder && items.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isReordering}
              isLoading={isReordering}
              onClick={onReorder}
              leadingIcon={isReordering ? undefined : <RotateCcw className="h-3.5 w-3.5" />}
            >
              Reorder
            </Button>
          ) : null}
          <Button
            type="button"
            variant={active ? "primary" : "outline"}
            size="sm"
            onClick={onView}
            trailingIcon={<ArrowRight className="h-3.5 w-3.5" />}
          >
            {active ? "Track order" : "View details"}
          </Button>
        </div>
      </div>
    </article>
  );
}

export function OrdersView({
  orders = [],
  activeOrder,
  tracking,
  ordersError,
  trackingLoading = false,
  trackingError = "",
  reorderingOrderId = null,
  busy,
  initialViewMode,
  onRefreshOrders,
  onSelectOrder,
  onTrackOrder,
  onReorderOrder,
  onDiscoverRestaurants,
}: OrdersViewProps) {
  const [viewMode, setViewMode] = useState<"history" | "details">(() =>
    initialViewMode ?? (activeOrder && !orders.length ? "details" : "history")
  );

  // If the user just placed a new order (tracking cleared, activeOrder set from checkout),
  // switch smoothly into details view.
  const selectedOrderId = activeOrder?.orderId ?? null;
  const trackingMatchesOrder = Boolean(
    selectedOrderId && tracking?.order?.id === selectedOrderId
  );

  // Automatically fetch tracking details whenever details mode opens for an order
  // without already-loaded tracking data — removes the stuck "Ready to load" gap.
  useEffect(() => {
    if (
      viewMode === "details" &&
      selectedOrderId &&
      !trackingMatchesOrder &&
      !trackingLoading &&
      !trackingError
    ) {
      onTrackOrder(selectedOrderId);
    }
  }, [
    viewMode,
    selectedOrderId,
    trackingMatchesOrder,
    trackingLoading,
    trackingError,
    onTrackOrder,
  ]);

  const sortedActiveOrders = orders.filter((o) => isActiveOrderStatus(o.status));
  const sortedPastOrders = orders.filter((o) => !isActiveOrderStatus(o.status));

  const matchedHistoryOrder = selectedOrderId
    ? orders.find((o) => o.id === selectedOrderId) ?? null
    : null;

  const deliveredAt =
    matchedHistoryOrder?.delivered_at ??
    tracking?.events?.find((e) => e.new_status.toUpperCase() === "DELIVERED")
      ?.created_at ??
    null;

  const displayStatus =
    (trackingMatchesOrder ? tracking?.order?.status : null) ||
    matchedHistoryOrder?.status ||
    activeOrder?.status ||
    "";
  const isTrackingBusy = trackingLoading || busy;

  if (ordersError && orders.length === 0 && !activeOrder) {
    return (
      <section aria-labelledby="orders-page-heading">
        <div className="mb-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-forest md:text-[11px]">
            Order activity
          </p>
          <h1
            id="orders-page-heading"
            className="mt-1 font-heading text-2xl font-bold tracking-tight text-charcoal md:mt-1.5 md:text-4xl"
          >
            Your orders
          </h1>
        </div>
        <ErrorState
          title="Unable to load your orders"
          description={ordersError}
          action={
            <Button
              type="button"
              variant="primary"
              onClick={onRefreshOrders}
              disabled={busy}
              leadingIcon={<RefreshCw className="h-4 w-4" />}
            >
              Try again
            </Button>
          }
        />
      </section>
    );
  }

  if (orders.length === 0 && !activeOrder) {
    return (
      <section aria-labelledby="orders-page-heading">
        <div className="mb-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-forest md:text-[11px]">
            Order activity
          </p>
          <h1
            id="orders-page-heading"
            className="mt-1 font-heading text-2xl font-bold tracking-tight text-charcoal md:mt-1.5 md:text-4xl"
          >
            Your orders
          </h1>
        </div>
        <EmptyState
          icon={<ReceiptText className="h-5 w-5" />}
          title="No orders yet"
          description="Place your first order and track it live right here."
          action={
            <Button
              type="button"
              variant="primary"
              onClick={onDiscoverRestaurants}
            >
              Discover restaurants
            </Button>
          }
        />
      </section>
    );
  }

  // Details / Tracking view
  if (viewMode === "details" && activeOrder) {
    return (
      <div className="space-y-4 md:space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {orders.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setViewMode("history")}
              leadingIcon={<ArrowLeft className="h-4 w-4" />}
            >
              All orders
            </Button>
          ) : (
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-forest">
              Order tracking
            </p>
          )}
          <button
            type="button"
            onClick={() => onTrackOrder(activeOrder.orderId)}
            disabled={isTrackingBusy}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-[12px] border border-border-subtle bg-surface px-3 text-xs font-semibold text-charcoal transition-colors hover:bg-subtle disabled:opacity-60"
          >
            <RefreshCw
              aria-hidden="true"
              className={cn("size-3.5", isTrackingBusy && "motion-safe:animate-spin")}
            />
            Refresh tracking
          </button>
        </div>

        <div className={RISE}>
          <ActiveOrderHero
            orderId={activeOrder.orderId}
            status={displayStatus}
            restaurantId={
              (trackingMatchesOrder ? tracking?.order?.restaurant_id : null) ??
              matchedHistoryOrder?.restaurant_id ??
              null
            }
            restaurantName={matchedHistoryOrder?.restaurant_name ?? null}
            estimatedDelivery={
              (trackingMatchesOrder ? tracking?.order?.estimated_delivery : null) ??
              matchedHistoryOrder?.estimated_delivery ??
              null
            }
            deliveredAt={deliveredAt}
            updatedAt={
              (trackingMatchesOrder ? tracking?.order?.updated_at : null) ??
              matchedHistoryOrder?.updated_at ??
              null
            }
            hasTracking={trackingMatchesOrder}
            isRefreshing={isTrackingBusy}
            onRefreshTracking={() => onTrackOrder(activeOrder.orderId)}
            onDiscoverRestaurants={onDiscoverRestaurants}
          />
        </div>

        {trackingMatchesOrder && tracking ? (
          <>
            {trackingError ? (
              <div
                role="alert"
                className="flex flex-col justify-between gap-3 rounded-[16px] border border-danger-border bg-danger-bg p-4 text-sm text-danger-fg sm:flex-row sm:items-center"
              >
                <span>{trackingError}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onTrackOrder(activeOrder.orderId)}
                  disabled={isTrackingBusy}
                  leadingIcon={<RefreshCw className="h-4 w-4" />}
                  className="shrink-0"
                >
                  Retry
                </Button>
              </div>
            ) : null}

            <div className={cn(RISE, "[animation-delay:60ms]")}>
              <OrderSummaryCards
                status={tracking.order.status}
                subtotal={tracking.order.subtotal}
                deliveryFee={tracking.order.delivery_fee}
                totalAmount={tracking.order.total_amount}
                estimatedDelivery={tracking.order.estimated_delivery}
                deliveredAt={deliveredAt}
                createdAt={tracking.order.created_at}
                updatedAt={tracking.order.updated_at}
              />
            </div>

            <div className={cn(RISE, "[animation-delay:120ms]")}>
              <OrderItemsCard
                items={tracking.items}
                subtotal={tracking.order.subtotal}
                deliveryFee={tracking.order.delivery_fee}
                totalAmount={tracking.order.total_amount}
              />
            </div>

            <div className={cn(RISE, "[animation-delay:180ms]")}>
              <DeliveryTracker
                status={tracking.order.status}
                restaurantId={tracking.order.restaurant_id}
                estimatedDelivery={tracking.order.estimated_delivery}
                events={tracking.events}
              />
            </div>

            <div className={cn(RISE, "[animation-delay:240ms]")}>
              <OrderActivity events={tracking.events} />
            </div>
          </>
        ) : trackingLoading ? (
          <section
            role="status"
            aria-live="polite"
            aria-busy="true"
            aria-label="Loading delivery details"
            className="space-y-4 rounded-[16px] border border-border-subtle bg-surface p-4 shadow-card md:rounded-[24px] md:p-7"
          >
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-lime-soft text-forest"
              >
                <Loader2 className="size-5 motion-safe:animate-spin" />
              </span>
              <div>
                <h2 className="font-heading text-base font-bold text-charcoal">
                  Loading delivery details…
                </h2>
                <p className="mt-0.5 text-xs text-secondary md:text-sm">
                  Fetching status, items, and milestone timeline.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-hidden="true">
              <div className="tg-skeleton h-16 rounded-[12px]" />
              <div className="tg-skeleton h-16 rounded-[12px]" />
              <div className="tg-skeleton h-16 rounded-[12px] col-span-2 sm:col-span-1" />
            </div>
            <div className="tg-skeleton h-20 rounded-[14px]" aria-hidden="true" />
          </section>
        ) : trackingError ? (
          <ErrorState
            title="Unable to load delivery details"
            description={trackingError}
            action={
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => onTrackOrder(activeOrder.orderId)}
                disabled={isTrackingBusy}
                leadingIcon={<RefreshCw className="h-4 w-4" />}
              >
                Retry tracking
              </Button>
            }
          />
        ) : (
          <div className="flex items-center gap-2 rounded-[16px] border border-border-subtle bg-surface p-4 text-sm text-secondary">
            <Clock className="size-4 shrink-0 text-forest" aria-hidden="true" />
            <span>Preparing delivery details…</span>
          </div>
        )}
      </div>
    );
  }

  // Order History view (Active first, then Past)
  return (
    <section aria-labelledby="orders-page-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-forest md:text-[11px]">
            Order activity
          </p>
          <h1
            id="orders-page-heading"
            className="mt-1 font-heading text-2xl font-bold tracking-tight text-charcoal md:mt-1.5 md:text-4xl"
          >
            Your orders
          </h1>
        </div>
        <button
          type="button"
          onClick={onRefreshOrders}
          disabled={busy}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-[12px] border border-border-subtle bg-surface px-3 text-xs font-semibold text-charcoal transition-colors hover:bg-subtle disabled:opacity-60"
        >
          <RefreshCw
            aria-hidden="true"
            className={cn("size-3.5", busy && "motion-safe:animate-spin")}
          />
          Refresh
        </button>
      </div>

      {ordersError ? (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-[16px] border border-danger-border bg-danger-bg p-4 text-sm text-danger-fg sm:flex-row sm:items-center"
        >
          <span>{ordersError}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefreshOrders}
            disabled={busy}
            leadingIcon={<RefreshCw className="h-4 w-4" />}
            className="shrink-0"
          >
            Retry
          </Button>
        </div>
      ) : null}

      {sortedActiveOrders.length > 0 ? (
        <div className="space-y-3">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-forest">
            Active orders ({sortedActiveOrders.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {sortedActiveOrders.map((order) => (
              <OrderHistoryCard
                key={order.id}
                order={order}
                isSelected={order.id === activeOrder?.orderId}
                isReordering={reorderingOrderId === order.id}
                onView={() => {
                  onSelectOrder?.({ orderId: order.id, status: order.status });
                  setViewMode("details");
                  onTrackOrder(order.id);
                }}
              />
            ))}
          </div>
        </div>
      ) : null}

      {sortedPastOrders.length > 0 ? (
        <div className="space-y-3">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-secondary">
            Past orders ({sortedPastOrders.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {sortedPastOrders.map((order) => (
              <OrderHistoryCard
                key={order.id}
                order={order}
                isSelected={order.id === activeOrder?.orderId}
                isReordering={reorderingOrderId === order.id}
                onView={() => {
                  onSelectOrder?.({ orderId: order.id, status: order.status });
                  setViewMode("details");
                  onTrackOrder(order.id);
                }}
                onReorder={
                  onReorderOrder ? () => onReorderOrder(order) : undefined
                }
              />
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
