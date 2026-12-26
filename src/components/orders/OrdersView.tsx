"use client";

import { Clock, Loader2, ReceiptText, RefreshCw } from "lucide-react";
import { Button, EmptyState, ErrorState, cn } from "@/components/ui";
import { ActiveOrderHero } from "./ActiveOrderHero";
import { DeliveryTracker } from "./DeliveryTracker";
import { OrderActivity } from "./OrderActivity";
import { OrderItemsCard, type OrderItemSummary } from "./OrderItemsCard";
import { OrderSummaryCards } from "./OrderSummaryCards";

const RISE = "motion-safe:animate-[twiggy-rise_0.5s_ease-out_backwards]";

export type ActiveOrderSummary = {
  orderId: string;
  status: string;
};

export type { OrderItemSummary };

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
  activeOrder: ActiveOrderSummary | null;
  tracking: OrderTrackingData | null;
  ordersError: string;
  trackingLoading?: boolean;
  trackingError?: string;
  busy: boolean;
  onRefreshOrders: () => void;
  onTrackOrder: (orderId: string) => void;
  onDiscoverRestaurants: () => void;
}

export function OrdersView({
  activeOrder,
  tracking,
  ordersError,
  trackingLoading = false,
  trackingError = "",
  busy,
  onRefreshOrders,
  onTrackOrder,
  onDiscoverRestaurants,
}: OrdersViewProps) {
  const displayStatus = tracking?.order?.status || activeOrder?.status || "";
  const isTrackingBusy = trackingLoading || busy;

  if (ordersError && !activeOrder) {
    return (
      <section aria-labelledby="orders-page-heading">
        <div className="mb-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-forest">
            Order activity
          </p>
          <h1
            id="orders-page-heading"
            className="mt-1.5 font-heading text-3xl font-bold tracking-tight text-charcoal sm:text-4xl"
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

  if (!activeOrder) {
    return (
      <section aria-labelledby="orders-page-heading">
        <div className="mb-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-forest">
            Order activity
          </p>
          <h1
            id="orders-page-heading"
            className="mt-1.5 font-heading text-3xl font-bold tracking-tight text-charcoal sm:text-4xl"
          >
            Your orders
          </h1>
        </div>
        <EmptyState
          icon={<ReceiptText className="h-5 w-5" />}
          title="No recent order in this session"
          description="Your next delicious meal is just a few steps away."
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

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-forest">
          Live order tracking
        </p>
        <button
          type="button"
          onClick={onRefreshOrders}
          disabled={busy}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-[12px] border border-border-subtle bg-surface px-3.5 text-xs font-semibold text-charcoal transition-colors hover:bg-subtle disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
        >
          <RefreshCw
            aria-hidden="true"
            className={cn("size-3.5", busy && "motion-safe:animate-spin")}
          />
          Refresh list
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

      <div className={RISE}>
        <ActiveOrderHero
          orderId={activeOrder.orderId}
          status={displayStatus}
          restaurantId={tracking?.order?.restaurant_id ?? null}
          estimatedDelivery={tracking?.order?.estimated_delivery ?? null}
          updatedAt={tracking?.order?.updated_at ?? null}
          hasTracking={Boolean(tracking?.order)}
          isRefreshing={isTrackingBusy}
          onRefreshTracking={() => onTrackOrder(activeOrder.orderId)}
          onDiscoverRestaurants={onDiscoverRestaurants}
        />
      </div>

      {tracking?.order ? (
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

          <div className={cn(RISE, "[animation-delay:80ms]")}>
            <OrderSummaryCards
              status={tracking.order.status}
              subtotal={tracking.order.subtotal}
              deliveryFee={tracking.order.delivery_fee}
              totalAmount={tracking.order.total_amount}
              estimatedDelivery={tracking.order.estimated_delivery}
              createdAt={tracking.order.created_at}
              updatedAt={tracking.order.updated_at}
            />
          </div>

          <div className={cn(RISE, "[animation-delay:160ms]")}>
            <OrderItemsCard
              items={tracking.items}
              subtotal={tracking.order.subtotal}
              deliveryFee={tracking.order.delivery_fee}
              totalAmount={tracking.order.total_amount}
            />
          </div>

          <div className={cn(RISE, "[animation-delay:240ms]")}>
            <DeliveryTracker
              status={tracking.order.status}
              restaurantId={tracking.order.restaurant_id}
              estimatedDelivery={tracking.order.estimated_delivery}
              events={tracking.events}
            />
          </div>

          <div className={cn(RISE, "[animation-delay:320ms]")}>
            <OrderActivity events={tracking.events} />
          </div>
        </>
      ) : trackingLoading ? (
        <section
          role="status"
          aria-live="polite"
          aria-busy="true"
          aria-label="Loading delivery details"
          className={cn(
            RISE,
            "[animation-delay:80ms] space-y-5 rounded-[24px] border border-border-subtle bg-surface p-5 shadow-card sm:p-7"
          )}
        >
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-lime-soft text-forest"
            >
              <Loader2 className="size-5 motion-safe:animate-spin" />
            </span>
            <div>
              <h2 className="font-heading text-base font-bold text-charcoal sm:text-lg">
                Loading delivery details…
              </h2>
              <p className="mt-0.5 text-sm text-secondary">
                Fetching the latest status, total breakdown, and milestone timeline.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-hidden="true">
            <div className="tg-skeleton h-16 rounded-[12px]" />
            <div className="tg-skeleton h-16 rounded-[12px]" />
            <div className="tg-skeleton h-16 rounded-[12px]" />
            <div className="tg-skeleton h-16 rounded-[12px]" />
          </div>
          <div className="tg-skeleton h-24 rounded-[16px]" aria-hidden="true" />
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
        <section
          aria-label="Load delivery details"
          className={cn(
            RISE,
            "[animation-delay:80ms] rounded-[24px] border border-dashed border-border-subtle bg-surface p-5 shadow-card sm:p-7"
          )}
        >
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3.5">
              <span
                aria-hidden="true"
                className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-lime-soft text-forest"
              >
                <Clock className="size-5" />
              </span>
              <div>
                <h2 className="font-heading text-base font-bold text-charcoal sm:text-lg">
                  Ready to load delivery details
                </h2>
                <p className="mt-1 text-sm text-secondary">
                  Fetch the latest status, total breakdown, and milestone
                  timeline for this order.
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => onTrackOrder(activeOrder.orderId)}
              isLoading={isTrackingBusy}
              leadingIcon={
                isTrackingBusy ? undefined : <RefreshCw className="h-4 w-4" />
              }
              className="shrink-0"
            >
              {isTrackingBusy ? "Loading..." : "Load tracking"}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
