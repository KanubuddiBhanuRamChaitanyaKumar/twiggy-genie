"use client";

import { AlertTriangle, MapPin, ShieldCheck, Store } from "lucide-react";
import { Button, Dialog } from "@/components/ui";
import { formatCurrency } from "@/lib/format";
import type { OrderPreview } from "@/types/checkout";

export interface ConfirmOrderDialogProps {
  open: boolean;
  preview: OrderPreview;
  isExpired: boolean;
  isPlacing: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  onRefreshPreview: () => void;
}

export function ConfirmOrderDialog({
  open,
  preview,
  isExpired,
  isPlacing,
  onCancel,
  onConfirm,
  onRefreshPreview,
}: ConfirmOrderDialogProps) {
  const itemCount = preview.items.reduce((sum, item) => sum + item.quantity, 0);
  const itemLabel = `${itemCount} ${itemCount === 1 ? "item" : "items"}`;

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title="Confirm your order"
      description="Please review these final details before placing your order."
      dismissible={!isPlacing}
      footer={
        <>
          <Button variant="outline" onClick={onCancel} disabled={isPlacing}>
            Cancel
          </Button>
          {isExpired ? (
            <Button
              variant="primary"
              onClick={onRefreshPreview}
              disabled={isPlacing}
            >
              Refresh preview
            </Button>
          ) : (
            <Button
              variant="primary"
              isLoading={isPlacing}
              onClick={onConfirm}
            >
              {isPlacing ? "Placing order..." : "Confirm & Place Order"}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-2.5 rounded-[16px] border border-border-subtle bg-subtle p-4 text-sm">
          <div className="flex items-start gap-2.5">
            <Store
              className="mt-0.5 h-4 w-4 shrink-0 text-forest"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-medium text-secondary">Restaurant</p>
              <p className="font-semibold text-charcoal">
                {preview.restaurant} ({itemLabel})
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <MapPin
              className="mt-0.5 h-4 w-4 shrink-0 text-forest"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-medium text-secondary">
                Delivery address
              </p>
              <p className="leading-snug text-charcoal">
                {preview.deliveryAddress}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-border-subtle pt-3">
            <span className="font-semibold text-charcoal">Total payable</span>
            <span className="font-heading text-lg font-bold tabular-nums text-forest">
              {formatCurrency(preview.total)}
            </span>
          </div>
        </div>

        {isExpired ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[12px] border border-danger-border bg-danger-bg p-3 text-sm text-danger-fg"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <p>
              This order preview has expired. Please refresh the preview to get
              updated pricing and ETA before placing your order.
            </p>
          </div>
        ) : preview.requiresConfirmation ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[12px] border border-warning-border bg-warning-bg p-3 text-sm text-warning-fg"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">Additional confirmation required</p>
              <p className="mt-0.5">
                {preview.confirmationReason ||
                  "This order requires your explicit confirmation before proceeding."}
              </p>
            </div>
          </div>
        ) : null}

        <p className="flex items-start gap-2 text-xs leading-relaxed text-secondary">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-forest"
            aria-hidden="true"
          />
          <span>
            By selecting Confirm &amp; Place Order, you explicitly approve this
            order total of {formatCurrency(preview.total)} (includes{" "}
            {formatCurrency(preview.deliveryFee)} delivery fee).
          </span>
        </p>
      </div>
    </Dialog>
  );
}
