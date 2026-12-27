"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Store,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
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
    <section aria-labelledby="checkout-preview-heading" className="pb-16 lg:pb-0">
      <div className="mb-4 md:mb-5">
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

      <div className="mb-5 md:mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={isExpired ? "danger" : "lime"}>
            {isExpired ? "Verification expired" : "Step 2 of 2"}
          </Badge>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-forest">
            Verified order summary
          </p>
        </div>
        <h1
          id="checkout-preview-heading"
          className="mt-1.5 font-heading text-2xl font-bold tracking-tight text-charcoal md:text-4xl"
        >
          {isExpired ? "Preview expired" : "Ready to place order"}
        </h1>
        <p className="mt-1.5 text-xs text-secondary md:mt-2 md:text-sm">
          {isExpired
            ? "Re-verify your order to refresh pricing, availability, and ETA."
            : "Your order has been verified against live menu availability, city, diet, allergen, and pricing checks. Tap Place order to confirm."}
        </p>
      </div>

      {!isExpired ? (
        <div
          role="status"
          aria-live="polite"
          className="mb-4 flex items-start gap-2.5 rounded-[14px] border border-success-border bg-success-bg p-3.5 text-sm text-forest md:mb-6 md:rounded-[16px] md:p-4"
        >
          <CheckCircle2
            className="mt-0.5 h-5 w-5 shrink-0"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="font-semibold">Order verified — ready for confirmation</p>
            <p className="mt-0.5 text-xs leading-relaxed text-forest/85 md:text-sm">
              No order has been placed yet. Review the server-verified summary
              below and explicitly tap <strong>Place order</strong> when ready.
            </p>
          </div>
        </div>
      ) : null}

      {isExpired ? (
        <div
          role="alert"
          className="mb-5 flex flex-col justify-between gap-4 rounded-[16px] border border-danger-border bg-danger-bg p-4 text-sm text-danger-fg sm:flex-row sm:items-center md:mb-6"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">This order verification has expired</p>
              <p className="mt-0.5">
                Re-verify your order to confirm current pricing, availability,
                and estimated delivery time. Place order stays hidden until
                re-verified.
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
            Re-verify order
          </Button>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6">
        <div className="min-w-0 space-y-3.5 md:space-y-4">
          {/* Delivery address card */}
          <div className="rounded-[14px] border border-forest bg-success-bg p-4 md:rounded-[16px] md:p-5">
            <div className="flex items-start gap-3">
              <MapPin
                className="mt-0.5 h-5 w-5 shrink-0 text-forest"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-heading text-sm font-bold text-charcoal md:text-base">
                  Delivery address
                </p>
                <p className="mt-1 text-xs leading-relaxed text-secondary md:text-sm">
                  {preview.deliveryAddress}
                </p>
              </div>
            </div>
          </div>

          {/* Estimated delivery & preview validity card */}
          <div className="flex flex-col gap-3 rounded-[14px] border border-success-border bg-success-bg/70 p-3.5 sm:flex-row sm:items-center sm:justify-between md:rounded-[16px] md:p-4">
            <div className="flex items-center gap-3">
              <span
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface text-forest md:h-10 md:w-10 md:rounded-[12px]"
                aria-hidden="true"
              >
                <Clock className="h-4 w-4 md:h-5 md:w-5" />
              </span>
              <div>
                <p className="text-xs font-semibold text-charcoal md:text-sm">
                  Estimated delivery
                </p>
                <p className="text-xs text-secondary md:text-sm">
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
                className="self-start rounded-[999px] bg-surface px-3 py-1.5 text-xs font-semibold text-forest tabular-nums sm:self-auto"
              >
                Valid until {formatTime(preview.expiresAt)} (
                {formatCountdown(remainingMs)})
              </p>
            ) : null}
          </div>

          {/* Restaurant & itemized summary card */}
          <Card padding="lg" className="rounded-[18px] p-4 shadow-card md:rounded-[24px] md:p-6">
            <div className="flex items-center gap-2.5 border-b border-border-subtle pb-3.5 md:pb-4">
              <Store className="h-5 w-5 text-forest" aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="font-heading text-base font-bold text-charcoal md:text-lg">
                  {preview.restaurant}
                </h2>
                <p className="text-xs text-secondary">
                  {itemCount} {itemCount === 1 ? "item" : "items"} in this verified order
                </p>
              </div>
            </div>

            <ul className="divide-y divide-border-subtle">
              {preview.items.map((item) => (
                <li
                  key={item.dishId}
                  className="flex items-start justify-between gap-4 py-3 text-sm md:py-3.5"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-charcoal">
                      {item.name} × {item.quantity}
                    </p>
                    <p className="mt-0.5 text-xs text-secondary tabular-nums">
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
              className="flex items-start gap-3 rounded-[14px] border border-warning-border bg-warning-bg p-3.5 text-sm text-warning-fg md:rounded-[16px] md:p-4"
            >
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">
                  Additional confirmation required
                </p>
                <p className="mt-1 text-xs leading-relaxed md:text-sm">
                  {preview.confirmationReason ||
                    "This order requires your explicit confirmation before placing."}
                </p>
              </div>
            </div>
          ) : null}

          <p className="flex items-start gap-2 rounded-[12px] border border-border-subtle bg-subtle px-3.5 py-2.5 text-xs leading-relaxed text-secondary">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-forest"
              aria-hidden="true"
            />
            <span>
              Simulated food ordering app — no real payment is collected or
              processed.
            </span>
          </p>
        </div>

        <BillDetailsCard
          mode="preview"
          subtotal={preview.subtotal}
          deliveryFee={preview.deliveryFee}
          total={preview.total}
          itemCount={itemCount}
          ctaLabel={isExpired ? "Re-verify order" : "Place order"}
          ctaDisabled={isPlacingOrder || isRefreshingPreview}
          ctaLoading={isExpired ? isRefreshingPreview : isPlacingOrder}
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
