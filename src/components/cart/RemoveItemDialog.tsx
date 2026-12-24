"use client";

import { Button, Dialog } from "@/components/ui";
import type { CartItem } from "@/types/catalog";

export interface RemoveItemDialogProps {
  item: CartItem | null;
  isRemoving?: boolean;
  onCancel: () => void;
  onConfirm: (item: CartItem) => void;
}

export function RemoveItemDialog({
  item,
  isRemoving = false,
  onCancel,
  onConfirm,
}: RemoveItemDialogProps) {
  return (
    <Dialog
      open={Boolean(item)}
      onClose={onCancel}
      title="Remove this item?"
      description={
        item
          ? `${item.name} will be removed from your cart.`
          : undefined
      }
      dismissible={!isRemoving}
      footer={
        <>
          <Button
            variant="outline"
            onClick={onCancel}
            disabled={isRemoving}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            isLoading={isRemoving}
            onClick={() => {
              if (item) onConfirm(item);
            }}
          >
            {isRemoving ? "Removing..." : "Remove item"}
          </Button>
        </>
      }
    />
  );
}
