"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bike,
  Check,
  ChefHat,
  ClipboardCheck,
  Clock,
  Copy,
  PackageCheck,
  RefreshCw,
  Store,
  XCircle,
} from "lucide-react";
import { cn } from "@/components/ui";
import { formatDateTime, formatStatusLabel } from "@/lib/format";
import {
  FOCUS_RING_ON_DARK,
  copyToClipboard,
  getStatusDescription,
  getStatusHeadlineParts,
  isActiveOrderStatus,
  splitEtaTimeParts,
} from "./orders-helpers";

function StatusGlyph({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  switch (status.toUpperCase()) {
    case "ACCEPTED":
    case "CONFIRMED":
    case "PLACED":
      return <ClipboardCheck aria-hidden="true" className={className} />;
    case "PREPARING":
      return <ChefHat aria-hidden="true" className={className} />;
    case "OUT_FOR_DELIVERY":
      return <Bike aria-hidden="true" className={className} />;
    case "DELIVERED":
      return <PackageCheck aria-hidden="true" className={className} />;
    case "CANCELLED":
      return <XCircle aria-hidden="true" className={className} />;
    default:
      return <Clock aria-hidden="true" className={className} />;
  }
}

type CopyState = "idle" | "copied" | "error";

export interface ActiveOrderHeroProps {
  orderId: string;
  status: string;
  restaurantId: string | null;
  restaurantName?: string | null;
  estimatedDelivery: string | null;
  deliveredAt?: string | null;
  updatedAt: string | null;
  hasTracking: boolean;
  isRefreshing: boolean;
  onRefreshTracking: () => void;
  onDiscoverRestaurants: () => void;
}

export function ActiveOrderHero({
  orderId,
  status,
  restaurantId,
  restaurantName,
  estimatedDelivery,
  deliveredAt,
  updatedAt,
  hasTracking,
  isRefreshing,
  onRefreshTracking,
  onDiscoverRestaurants,
}: ActiveOrderHeroProps) {
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const copyResetTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyResetTimer.current) window.clearTimeout(copyResetTimer.current);
    };
  }, []);

  async function handleCopyOrderId() {
    if (copyResetTimer.current) window.clearTimeout(copyResetTimer.current);
    const copied = await copyToClipboard(orderId);
    setCopyState(copied ? "copied" : "error");
    copyResetTimer.current = window.setTimeout(() => setCopyState("idle"), 2200);
  }

  const upperStatus = status.toUpperCase();
  const isCancelled = upperStatus === "CANCELLED";
  const isDelivered = upperStatus === "DELIVERED";
  const isActive = isActiveOrderStatus(status);
  const headline = getStatusHeadlineParts(status);
  const statusLabel = formatStatusLabel(status);
  // Delivered orders show actual completion time (never an active ETA or "Pending").
  const deliveredParts = isDelivered ? splitEtaTimeParts(deliveredAt) : null;
  const etaParts = !isCancelled && !isDelivered ? splitEtaTimeParts(estimatedDelivery) : null;

  const etaHeading = isDelivered
    ? "Delivered"
    : isCancelled
      ? "Order status"
      : "Estimated delivery";

  const etaBadgeLabel = isCancelled
    ? "Cancelled"
    : isDelivered
      ? "Completed"
      : !hasTracking
        ? isRefreshing
          ? "Loading"
          : "Unavailable"
        : statusLabel;

  const etaNote = isCancelled
    ? "This order will not be delivered"
    : isDelivered
      ? deliveredAt
        ? `Completed on ${formatDateTime(deliveredAt)}`
        : "Your order has been delivered"
      : !hasTracking
        ? isRefreshing
          ? "Loading delivery window…"
          : "Tap Refresh tracking to check delivery time"
        : !etaParts
          ? "Delivery window unavailable"
          : "Estimated arrival from order record";

  const lastUpdatedLabel = isRefreshing
    ? "Checking for order updates…"
    : updatedAt
      ? `Last updated ${formatDateTime(updatedAt)}`
      : isDelivered
        ? "Order completed"
        : "Tap Refresh tracking to load live details";

  const copyAnnouncement =
    copyState === "copied"
      ? `Order ID ${orderId} copied to clipboard.`
      : copyState === "error"
        ? `Could not copy automatically. Your order ID is ${orderId}.`
        : "";

  return (
    <section
      aria-labelledby="active-order-heading"
      className="relative isolate overflow-hidden rounded-[18px] bg-forest text-canvas shadow-lift md:rounded-[24px]"
    >
      {/* Soft lime light from the top-right plus the dotted texture shared with the Discover hero. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_88%_0%,rgba(201,239,120,0.22)_0%,rgba(201,239,120,0)_55%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 hidden w-3/5 bg-[radial-gradient(rgba(201,239,120,0.16)_1px,transparent_1px)] bg-[length:18px_18px] [mask-image:linear-gradient(to_left,black,transparent)] lg:block"
      />

      <div className="relative px-3.5 py-4 md:px-9 md:py-10 lg:px-12 lg:py-12">
        <div className="grid gap-4 md:gap-7 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-center lg:gap-12 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-bold",
                  isCancelled
                    ? "bg-danger-bg text-danger-fg"
                    : "bg-lime text-forest"
                )}
              >
                {isActive ? (
                  <span aria-hidden="true" className="relative flex size-2">
                    <span className="absolute inline-flex size-full rounded-full bg-forest/60 motion-safe:animate-ping" />
                    <span className="relative inline-flex size-2 rounded-full bg-forest" />
                  </span>
                ) : (
                  <StatusGlyph status={status} className="size-4" />
                )}
                {statusLabel}
              </span>

              <button
                type="button"
                onClick={() => void handleCopyOrderId()}
                aria-label={`Copy order ID ${orderId}`}
                className={cn(
                  "inline-flex min-h-11 max-w-full min-w-0 items-center gap-2.5 rounded-2xl border border-lime/25 bg-lime/10 pl-4 pr-3.5 py-2 text-left text-canvas transition-colors hover:border-lime/50 hover:bg-lime/15 sm:rounded-full sm:py-0",
                  FOCUS_RING_ON_DARK
                )}
              >
                <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-mist">
                  Order ID
                </span>
                <span className="min-w-0 break-all font-heading text-[14px] font-bold tracking-[0.02em] sm:break-normal sm:text-[15px]">
                  {orderId}
                </span>
                <span aria-hidden="true" className="h-4 w-px shrink-0 bg-lime/25" />
                <span
                  aria-hidden="true"
                  className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-lime"
                >
                  {copyState === "copied" ? (
                    <Check className="size-3.5" strokeWidth={2.5} />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  <span className="grid">
                    <span className={cn(copyState !== "idle" && "invisible")}>
                      Copy
                    </span>
                    <span
                      className={cn(
                        "col-start-1 row-start-1",
                        copyState === "idle" && "invisible"
                      )}
                    >
                      {copyState === "error" ? "Try again" : "Copied"}
                    </span>
                  </span>
                </span>
              </button>
            </div>

            <h1
              id="active-order-heading"
              className="mt-3 text-balance font-heading text-[1.45rem] font-extrabold leading-[1.15] tracking-[-0.025em] text-canvas md:mt-6 md:text-[2.75rem] md:leading-[1.05] md:tracking-[-0.03em] lg:text-[3rem]"
            >
              {headline.lead}{" "}
              <span className="text-lime">{headline.accent}</span>
            </h1>

            <p className="mt-2 max-w-xl text-pretty text-[12.5px] leading-relaxed text-mist md:mt-4 md:text-base">
              {getStatusDescription(status)}
            </p>
          </div>

          <div className="rounded-[14px] bg-lime p-3.5 text-forest md:rounded-[16px] md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-forest/80">
                <Clock aria-hidden="true" className="size-3.5" />
                {etaHeading}
              </p>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-forest px-2.5 py-1 text-[11px] font-semibold text-lime">
                <StatusGlyph status={status} className="size-3.5" />
                {etaBadgeLabel}
              </span>
            </div>

            {isDelivered ? (
              deliveredParts ? (
                <p className="mt-2 flex items-baseline gap-1.5 font-heading font-extrabold tabular-nums md:mt-3">
                  <span className="text-[2.25rem] leading-none tracking-[-0.04em] md:text-6xl lg:text-[3.4rem]">
                    {deliveredParts.time}
                  </span>
                  {deliveredParts.period ? (
                    <span className="text-base font-bold md:text-2xl">
                      {deliveredParts.period}
                    </span>
                  ) : null}
                </p>
              ) : (
                <p className="mt-2 font-heading text-[1.75rem] font-extrabold leading-tight tracking-[-0.03em] md:mt-3 md:text-[2.25rem]">
                  Delivered
                </p>
              )
            ) : etaParts ? (
              <p className="mt-2 flex items-baseline gap-1.5 font-heading font-extrabold tabular-nums md:mt-3">
                <span className="text-[2.25rem] leading-none tracking-[-0.04em] md:text-6xl lg:text-[3.4rem]">
                  {etaParts.time}
                </span>
                {etaParts.period ? (
                  <span className="text-base font-bold md:text-2xl">
                    {etaParts.period}
                  </span>
                ) : null}
              </p>
            ) : (
              <p className="mt-2 font-heading text-[1.75rem] font-extrabold leading-tight tracking-[-0.03em] md:mt-3 md:text-[2.25rem]">
                {isCancelled
                  ? "Cancelled"
                  : !hasTracking && isRefreshing
                    ? "Loading…"
                    : "Unavailable"}
              </p>
            )}

            <p className="mt-2.5 text-sm font-medium text-forest/80">
              {etaNote}
            </p>

            {restaurantName || restaurantId ? (
              <div className="mt-5 border-t border-forest/15 pt-4">
                <p className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                  <Store aria-hidden="true" className="size-4 shrink-0" />
                  <span className="truncate">
                    {restaurantName || `Restaurant ${restaurantId}`}
                  </span>
                </p>
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-lime/15 pt-4 md:mt-8 md:gap-4 md:pt-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid grid-cols-2 gap-2 md:flex md:flex-row md:flex-wrap md:items-center md:gap-3">
            <button
              type="button"
              onClick={onRefreshTracking}
              disabled={isRefreshing}
              aria-busy={isRefreshing}
              className={cn(
                "inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[11px] bg-lime px-3 text-xs font-semibold text-forest transition-colors hover:bg-lime-deep disabled:cursor-wait disabled:opacity-80 md:min-h-12 md:gap-2 md:rounded-[12px] md:px-5 md:text-sm",
                FOCUS_RING_ON_DARK
              )}
            >
              <RefreshCw
                aria-hidden="true"
                className={cn("size-3.5 md:size-4", isRefreshing && "motion-safe:animate-spin")}
              />
              Refresh tracking
            </button>

            <button
              type="button"
              onClick={onDiscoverRestaurants}
              className={cn(
                "inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[11px] border border-lime/30 bg-lime/10 px-3 text-xs font-semibold text-canvas transition-colors hover:border-lime/60 hover:bg-lime/15 md:min-h-12 md:gap-2 md:rounded-[12px] md:px-5 md:text-sm",
                FOCUS_RING_ON_DARK
              )}
            >
              Browse kitchens
              <ArrowRight aria-hidden="true" className="size-3.5 md:size-4" />
            </button>
          </div>

          <p
            aria-live="polite"
            className="text-pretty text-xs font-medium text-mist lg:max-w-xs lg:text-right"
          >
            {lastUpdatedLabel}
          </p>
        </div>
      </div>

      <p aria-live="polite" className="sr-only">
        {copyAnnouncement}
      </p>
    </section>
  );
}
