"use client";

import { useState } from "react";
import { Plus, RefreshCw, ShoppingBag } from "lucide-react";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
} from "@/components/ui";
import type { Cart, CartItem } from "@/types/catalog";
import type { Address, OrderPreview } from "@/types/checkout";
import { AddressSelectCard } from "./AddressSelectCard";
import { BillDetailsCard } from "./BillDetailsCard";
import { CartItemRow } from "./CartItemRow";
import { CheckoutPreviewView } from "./CheckoutPreviewView";
import { RemoveItemDialog } from "./RemoveItemDialog";

export interface CartViewProps {
  cart: Cart | null;
  cartError: string;
  isLoadingCart?: boolean;
  pendingDishId: string | null;
  pendingDishIds?: ReadonlySet<string>;
  isCartSyncing?: boolean;
  addresses: Address[];
  selectedAddressId: string;
  preview: OrderPreview | null;
  isCreatingPreview: boolean;
  isPlacingOrder: boolean;
  confirmDialogOpen: boolean;
  onRetryLoadCart: () => void;
  onExploreRestaurants: () => void;
  onAddMoreItems: (restaurantId: string) => void;
  onUpdateQuantity: (dishId: string, nextQuantity: number) => void;
  onRemoveItem: (dishId: string) => void;
  onSelectAddress: (addressId: string) => void;
  onManageAddresses: () => void;
  onCreatePreview: () => void;
  onBackFromPreview: () => void;
  onOpenConfirmDialog: () => void;
  onCloseConfirmDialog: () => void;
  onConfirmAndPlace: () => void;
}

export function CartView({
  cart,
  cartError,
  isLoadingCart = false,
  pendingDishId,
  pendingDishIds,
  isCartSyncing = false,
  addresses,
  selectedAddressId,
  preview,
  isCreatingPreview,
  isPlacingOrder,
  confirmDialogOpen,
  onRetryLoadCart,
  onExploreRestaurants,
  onAddMoreItems,
  onUpdateQuantity,
  onRemoveItem,
  onSelectAddress,
  onManageAddresses,
  onCreatePreview,
  onBackFromPreview,
  onOpenConfirmDialog,
  onCloseConfirmDialog,
  onConfirmAndPlace,
}: CartViewProps) {
  const [itemToRemove, setItemToRemove] = useState<CartItem | null>(null);

  if (preview) {
    return (
      <CheckoutPreviewView
        preview={preview}
        confirmDialogOpen={confirmDialogOpen}
        isRefreshingPreview={isCreatingPreview}
        isPlacingOrder={isPlacingOrder}
        onBackToCart={onBackFromPreview}
        onOpenConfirmDialog={onOpenConfirmDialog}
        onCloseConfirmDialog={onCloseConfirmDialog}
        onConfirmAndPlace={onConfirmAndPlace}
        onRefreshPreview={onCreatePreview}
      />
    );
  }

  return (
    <section aria-labelledby="cart-page-heading" className="pb-24 lg:pb-0">
      <div className="mb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-forest">
          Your order
        </p>
        <h1
          id="cart-page-heading"
          className="mt-1.5 font-heading text-3xl font-bold tracking-tight text-charcoal sm:text-4xl"
        >
          Your cart
        </h1>
        <p className="mt-2 text-sm text-secondary">
          Review your items and delivery address before checkout preview.
        </p>
      </div>

      {cartError && cart && cart.items.length > 0 ? (
        <div
          role="alert"
          className="mb-5 flex flex-col justify-between gap-3 rounded-[16px] border border-danger-border bg-danger-bg p-4 text-sm text-danger-fg sm:flex-row sm:items-center"
        >
          <span>{cartError}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={onRetryLoadCart}
            leadingIcon={<RefreshCw className="h-4 w-4" />}
            className="shrink-0"
          >
            Retry
          </Button>
        </div>
      ) : null}

      {isLoadingCart && !cart ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Card padding="lg" className="space-y-4 rounded-[24px]">
            <Skeleton className="h-6 w-44" />
            <Skeleton className="h-24 w-full" rounded="card" />
            <Skeleton className="h-24 w-full" rounded="card" />
          </Card>
          <Card padding="lg" className="space-y-4 rounded-[24px]">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-14 w-full" rounded="card" />
          </Card>
        </div>
      ) : cartError && (!cart || cart.items.length === 0) ? (
        <ErrorState
          title="Unable to load your cart"
          description={cartError}
          action={
            <Button variant="primary" onClick={onRetryLoadCart}>
              Try again
            </Button>
          }
        />
      ) : !cart || cart.items.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-5 w-5" />}
          title="Your cart is empty"
          description="Add a dish from a restaurant to get started."
          action={
            <Button variant="primary" onClick={onExploreRestaurants}>
              Explore restaurants
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <div className="min-w-0 space-y-5">
            <Card padding="lg" className="rounded-[24px] shadow-card">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-secondary">
                    Ordering from
                  </p>
                  <h2 className="mt-1 font-heading text-xl font-bold text-charcoal">
                    {cart.restaurantName}
                  </h2>
                </div>
                <p className="text-sm font-medium text-secondary tabular-nums">
                  {cart.itemCount} {cart.itemCount === 1 ? "item" : "items"}
                </p>
              </div>

              <div className="space-y-3">
                {cart.items.map((item) => (
                  <CartItemRow
                    key={item.dish_id}
                    item={item}
                    isUpdating={Boolean(
                      pendingDishIds?.has(item.dish_id) ||
                        pendingDishId === item.dish_id
                    )}
                    onIncrement={onUpdateQuantity}
                    onDecrement={(dishId, nextQty) => {
                      if (nextQty < 1) {
                        setItemToRemove(item);
                        return;
                      }
                      onUpdateQuantity(dishId, nextQty);
                    }}
                    onRequestRemove={(selected) => setItemToRemove(selected)}
                  />
                ))}
              </div>

              <div className="mt-5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onAddMoreItems(cart.restaurantId)}
                  leadingIcon={<Plus className="h-4 w-4" />}
                >
                  Add more items
                </Button>
              </div>
            </Card>

            <Card padding="lg" className="rounded-[24px] shadow-card">
              <AddressSelectCard
                addresses={addresses}
                selectedAddressId={selectedAddressId}
                onSelectAddress={onSelectAddress}
                onManageAddresses={onManageAddresses}
              />
            </Card>
          </div>

          <BillDetailsCard
            mode="cart"
            subtotal={cart.subtotal}
            itemCount={cart.itemCount}
            ctaLabel={
              isCreatingPreview
                ? "Preparing..."
                : isCartSyncing
                  ? "Syncing..."
                  : "Review order"
            }
            ctaLoading={isCreatingPreview || isCartSyncing}
            ctaDisabled={isCartSyncing || Boolean(pendingDishId)}
            onCtaClick={onCreatePreview}
          />
        </div>
      )}

      <RemoveItemDialog
        item={itemToRemove}
        isRemoving={Boolean(itemToRemove && pendingDishId === itemToRemove.dish_id)}
        onCancel={() => setItemToRemove(null)}
        onConfirm={(item) => {
          setItemToRemove(null);
          onRemoveItem(item.dish_id);
        }}
      />
    </section>
  );
}
