"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { Card } from "@/components/ui";
import { formatCurrency } from "@/lib/format";

export interface BillDetailsCardProps {
  mode: "cart" | "preview";
  subtotal: number;
  deliveryFee?: number;
  total?: number;
  itemCount: number;
  ctaLabel: string;
  onCtaClick: () => void;
  ctaLoading?: boolean;
  ctaDisabled?: boolean;
  helperNote?: string;
}

export function BillDetailsCard({
  mode,
  subtotal,
  deliveryFee,
  total,
  itemCount,
  ctaLabel,
  onCtaClick,
  ctaLoading = false,
  ctaDisabled = false,
  helperNote,
}: BillDetailsCardProps) {
  const isPreview = mode === "preview";
  const displayTotal = isPreview ? (total ?? subtotal) : subtotal;
  const itemLabel = `${itemCount} ${itemCount === 1 ? "item" : "items"}`;
  const isButtonDisabled = Boolean(ctaDisabled || ctaLoading);

  return (
    <>
      <aside className="space-y-4 lg:sticky lg:top-24">
        <Card
          padding="lg"
          className="rounded-[18px] p-4 shadow-card md:rounded-[24px] md:p-6"
        >
          <h2 className="font-heading text-base font-bold leading-6 text-charcoal md:text-lg">
            Bill details
          </h2>

          <dl className="mt-4 space-y-2.5 text-sm md:mt-5 md:space-y-3">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-secondary">Item subtotal</dt>
              <dd className="font-medium tabular-nums text-charcoal">
                {formatCurrency(subtotal)}
              </dd>
            </div>

            <div className="flex items-center justify-between gap-4">
              <dt className="text-secondary">Delivery fee</dt>
              <dd className="font-medium tabular-nums text-charcoal">
                {isPreview && deliveryFee !== undefined
                  ? formatCurrency(deliveryFee)
                  : "Calculated at verification"}
              </dd>
            </div>

            <div className="flex items-center justify-between gap-4">
              <dt className="text-secondary">Taxes</dt>
              <dd className="font-medium tabular-nums text-charcoal">₹0</dd>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-border-subtle pt-3.5 md:pt-4">
              <dt className="font-heading text-base font-bold text-charcoal">
                {isPreview ? "Verified order total" : "Cart subtotal"}
              </dt>
              <dd className="font-heading text-lg font-bold tabular-nums text-charcoal">
                {formatCurrency(displayTotal)}
              </dd>
            </div>
          </dl>

          <p className="mt-3 text-xs leading-relaxed text-secondary">
            {helperNote ??
              (isPreview
                ? "Simulated order — no real payment is charged. Your order is placed only after you explicitly confirm."
                : "Cart subtotal before delivery fee. Verify your order next to lock in fees, ETA, and final total.")}
          </p>
        </Card>

        {/* Desktop attached Forest/Lime CTA bar */}
        <div
          data-surface="forest"
          className="hidden items-center justify-between gap-3 rounded-[16px] bg-forest p-3 pl-5 text-canvas shadow-card lg:flex"
        >
          <div className="min-w-0 leading-tight">
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-mist">
              {isPreview ? "Verified total" : "Cart subtotal"}
            </p>
            <p className="font-heading text-xl font-bold tabular-nums">
              {formatCurrency(displayTotal)}
            </p>
            <p className="text-xs text-mist">{itemLabel}</p>
          </div>

          <button
            type="button"
            onClick={onCtaClick}
            disabled={isButtonDisabled}
            aria-busy={ctaLoading || undefined}
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-[12px] bg-lime px-5 text-sm font-semibold text-forest transition-colors hover:bg-lime-deep active:bg-lime-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime disabled:cursor-not-allowed disabled:bg-disabled-bg disabled:text-disabled-fg"
          >
            {ctaLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : null}
            <span>{ctaLabel}</span>
            {!ctaLoading ? (
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            ) : null}
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet sticky Forest/Lime CTA bar (above 56px MobileBottomNav z-30, below Dialog z-50) */}
      <div
        role="region"
        aria-label={isPreview ? "Verified order total and placement" : "Cart subtotal and review"}
        data-surface="forest"
        className="fixed inset-x-0 z-40 px-3 bottom-[calc(56px+env(safe-area-inset-bottom)+8px)] md:px-4 md:bottom-[calc(16px+env(safe-area-inset-bottom))] lg:hidden"
      >
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3 rounded-[16px] border border-forest-deep/30 bg-forest p-2.5 pl-4 text-canvas shadow-rail">
          <div className="min-w-0 leading-tight">
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-mist">
              {isPreview ? "Verified total" : "Subtotal"}
            </p>
            <p className="font-heading text-lg font-bold tabular-nums">
              {formatCurrency(displayTotal)}
            </p>
            <p className="text-[11px] text-mist">{itemLabel}</p>
          </div>

          <button
            type="button"
            onClick={onCtaClick}
            disabled={isButtonDisabled}
            aria-busy={ctaLoading || undefined}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[12px] bg-lime px-4 text-sm font-semibold text-forest transition-colors hover:bg-lime-deep active:bg-lime-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime disabled:cursor-not-allowed disabled:bg-disabled-bg disabled:text-disabled-fg"
          >
            {ctaLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : null}
            <span>{ctaLabel}</span>
            {!ctaLoading ? (
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            ) : null}
          </button>
        </div>
      </div>
    </>
  );
}
