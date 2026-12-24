"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  MapPin,
  RefreshCw,
  Store,
} from "lucide-react";
import { Button, Card } from "@/components/ui";
import { formatCurrency, formatTime } from "@/lib/format";
import type { OrderPreview } from "@/types/checkout";
import { BillDetailsCard } from "./BillDetailsCard";
import { ConfirmOrderDialog } from "./ConfirmOrderDialog";

export interface CheckoutPreviewViewProps {
  preview: OrderPreview;
  confirmDialogOpen: boolean;
  isRefreshingPreview: boolean;
  isPlacingOrder: boolean;
  onBackToCart: () => void;
  onOpenConfirmDialog: () => void;
  onCloseConfirmDialog: () => void;
  onConfirmAndPlace: () => void;
  onRefreshPreview: () => void;
}

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function CheckoutPreviewView({
  preview,
  confirmDialogOpen,
  isRefreshingPreview,
  isPlacingOrder,
  onBackToCart,
  onOpenConfirmDialog,
  onCloseConfirmDialog,
  onConfirmAndPlace,
  onRefreshPreview,
}: CheckoutPreviewViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  const expiresAtMs = new Date(preview.expiresAt).getTime();
  const hasValidExpiry = Number.isFinite(expiresAtMs);
  const remainingMs = hasValidExpiry ? expiresAtMs - nowMs : 0;
  const isExpired = hasValidExpiry && remainingMs <= 0;
  const itemCount = preview.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <section aria-labelledby="checkout-preview-heading" className="pb-24 lg:pb-0">
      <div className="mb-5">
        <Button
          variant="outline"
          size="sm"
          onClick={onBackToCart}
          disabled={isPlacingOrder}
          leadingIcon={<ArrowLeft className="h-4 w-4" />}
        >
          Back to cart
        </Button>
      </div>

      <div className="mb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-forest">
          Review order
        </p>
        <h1
          id="checkout-preview-heading"
          className="mt-1.5 font-heading text-3xl font-bold tracking-tight text-charcoal sm:text-4xl"
        >
          Checkout preview
        </h1>
        <p className="mt-2 text-sm text-secondary">
          Confirm the delivery details and review your final total before
          placing the order.
        </p>
      </div>

      {isExpired ? (
        <div
          role="alert"
          className="mb-6 flex flex-col justify-between gap-4 rounded-[16px] border border-danger-border bg-danger-bg p-4 text-sm text-danger-fg sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">This order preview has expired</p>
              <p className="mt-0.5">
                Refresh your preview to verify current pricing, availability,
                and estimated delivery time.
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            isLoading={isRefreshingPreview}
            onClick={onRefreshPreview}
            leadingIcon={<RefreshCw className="h-4 w-4" />}
            className="shrink-0"
          >
            Refresh preview
          </Button>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="min-w-0 space-y-4">
          {/* Delivery address card */}
          <div className="rounded-[16px] border border-forest bg-success-bg p-5">
            <div className="flex items-start gap-3">
              <MapPin
                className="mt-0.5 h-5 w-5 shrink-0 text-forest"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-heading text-base font-bold text-charcoal">
                  Delivery address
                </p>
                <p className="mt-1 text-sm leading-relaxed text-secondary">
                  {preview.deliveryAddress}
                </p>
              </div>
            </div>
          </div>

          {/* Estimated delivery & preview validity card */}
          <div className="flex flex-col gap-3 rounded-[16px] border border-success-border bg-success-bg/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-surface text-forest"
                aria-hidden="true"
              >
                <Clock className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-charcoal">
                  Estimated delivery
                </p>
                <p className="text-sm text-secondary">
                  {preview.etaMinutes} minutes
                  {preview.estimatedDeliveryAt
                    ? ` · Arrives around ${formatTime(preview.estimatedDeliveryAt)}`
                    : ""}
                </p>
              </div>
            </div>

            {hasValidExpiry && !isExpired ? (
              <p
                aria-live="polite"
                className="rounded-[999px] bg-surface px-3 py-1.5 text-xs font-semibold text-forest tabular-nums"
              >
                Valid until {formatTime(preview.expiresAt)} (
                {formatCountdown(remainingMs)})
              </p>
            ) : null}
          </div>

          {/* Restaurant & itemized summary card */}
          <Card padding="lg" className="rounded-[24px] shadow-card">
            <div className="flex items-center gap-2.5 border-b border-border-subtle pb-4">
              <Store className="h-5 w-5 text-forest" aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="font-heading text-lg font-bold text-charcoal">
                  {preview.restaurant}
                </h2>
                <p className="text-xs text-secondary">
                  {itemCount} {itemCount === 1 ? "item" : "items"} in this order
                </p>
              </div>
            </div>

            <ul className="divide-y divide-border-subtle">
              {preview.items.map((item) => (
                <li
                  key={item.dishId}
                  className="flex items-start justify-between gap-4 py-3.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-charcoal">
                      {item.name} × {item.quantity}
                    </p>
                    <p className="mt-0.5 text-xs text-secondary">
                      {formatCurrency(item.unitPrice)} each
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-charcoal">
                    {formatCurrency(item.lineTotal)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          {preview.requiresConfirmation && !isExpired ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-[16px] border border-warning-border bg-warning-bg p-4 text-sm text-warning-fg"
            >
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">
                  Additional confirmation required
                </p>
                <p className="mt-1 leading-relaxed">
                  {preview.confirmationReason ||
                    "This order requires your explicit confirmation before placing."}
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <BillDetailsCard
          mode="preview"
          subtotal={preview.subtotal}
          deliveryFee={preview.deliveryFee}
          total={preview.total}
          itemCount={itemCount}
          ctaLabel={isExpired ? "Preview expired" : "Confirm & Place Order"}
          ctaDisabled={isExpired || isPlacingOrder || isRefreshingPreview}
          ctaLoading={isPlacingOrder}
          onCtaClick={() => {
            if (isExpired) {
              onRefreshPreview();
              return;
            }
            onOpenConfirmDialog();
          }}
        />
      </div>

      <ConfirmOrderDialog
        open={confirmDialogOpen}
        preview={preview}
        isExpired={isExpired}
        isPlacing={isPlacingOrder}
        onCancel={onCloseConfirmDialog}
        onConfirm={onConfirmAndPlace}
        onRefreshPreview={() => {
          onCloseConfirmDialog();
          onRefreshPreview();
        }}
      />
    </section>
  );
}
