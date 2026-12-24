"use client";

import { AlertTriangle } from "lucide-react";
import { Button, Dialog } from "@/components/ui";

export interface ReplaceCartDialogProps {
  open: boolean;
  currentRestaurantName: string;
  currentItemCount: number;
  targetRestaurantName: string;
  isReplacing?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ReplaceCartDialog({
  open,
  currentRestaurantName,
  currentItemCount,
  targetRestaurantName,
  isReplacing = false,
  onCancel,
  onConfirm,
}: ReplaceCartDialogProps) {
  const itemLabel = `${currentItemCount} ${
    currentItemCount === 1 ? "item" : "items"
  }`;

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title="Replace cart item?"
      description={`Your cart contains ${itemLabel} from ${currentRestaurantName}. Do you want to discard the selection and add dishes from ${targetRestaurantName}?`}
      dismissible={!isReplacing}
      footer={
        <>
          <Button variant="outline" onClick={onCancel} disabled={isReplacing}>
            NO
          </Button>
          <Button
            variant="destructive"
            onClick={onConfirm}
            disabled={isReplacing}
          >
            YES, CLEAR CART
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-2.5 rounded-[12px] border border-warning-border bg-warning-bg p-3 text-sm text-warning-fg">
        <AlertTriangle
          className="mt-0.5 h-4 w-4 shrink-0"
          aria-hidden="true"
        />
        <p className="leading-relaxed">
          Your current cart from{" "}
          <strong className="font-semibold">{currentRestaurantName}</strong>{" "}
          will only be cleared if the new dish from{" "}
          <strong className="font-semibold">{targetRestaurantName}</strong>{" "}
          passes all availability and dietary checks.
        </p>
      </div>
    </Dialog>
  );
}
