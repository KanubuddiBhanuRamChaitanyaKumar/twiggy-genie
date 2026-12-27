"use client";

import { useState } from "react";
import {
  ArrowLeft,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Store,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
} from "@/components/ui";
import { formatCurrency } from "@/lib/format";
import { getRestaurantImage, getRestaurantImageAlt } from "@/lib/restaurant-images";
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
  restaurantCity?: string | null;
  cityMismatch?: boolean;
  reviewStepOpen?: boolean;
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
  onOpenReview?: () => void;
  onBackFromReview?: () => void;
  onCreatePreview: () => void;
  onBackFromPreview: () => void;
  onOpenConfirmDialog: () => void;
  onCloseConfirmDialog: () => void;
  onConfirmAndPlace: () => void;
}

function RestaurantThumb({
  restaurantId,
  restaurantName,
}: {
  restaurantId: string;
  restaurantName: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = getRestaurantImage({ id: restaurantId, cuisine: undefined });

  if (src && !imgFailed) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={src}
        alt={getRestaurantImageAlt({
          id: restaurantId,
          name: restaurantName,
          cuisine: undefined,
        })}
        onError={() => setImgFailed(true)}
        className="size-11 shrink-0 rounded-[12px] border border-border-subtle object-cover md:size-12"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex size-11 shrink-0 items-center justify-center rounded-[12px] border border-border-subtle bg-subtle text-forest md:size-12"
    >
      <Store className="size-5" strokeWidth={1.8} />
    </span>
  );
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
  restaurantCity,
  cityMismatch = false,
  reviewStepOpen = false,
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
  onOpenReview,
  onBackFromReview,
  onCreatePreview,
  onBackFromPreview,
  onOpenConfirmDialog,
  onCloseConfirmDialog,
  onConfirmAndPlace,
}: CartViewProps) {
  const [itemToRemove, setItemToRemove] = useState<CartItem | null>(null);

  const effectiveRestaurantCity = restaurantCity ?? cart?.restaurantCity ?? null;
  const selectedAddress =
    addresses.find((address) => address.id === selectedAddressId) ??
    addresses.find((address) => address.is_default) ??
    addresses[0] ??
    null;

  // Step 2 (verified summary): only here is Place order rendered.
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

  // Step 1 (explicit review before server verification): NO Place order button.
  if (reviewStepOpen && cart && cart.items.length > 0) {
    const canVerify =
      !isCartSyncing &&
      !isCreatingPreview &&
      !pendingDishId &&
      Boolean(selectedAddress) &&
      !cityMismatch;

    return (
      <section aria-labelledby="review-order-heading" className="pb-16 lg:pb-0">
        <div className="mb-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onBackFromReview?.()}
            disabled={isCreatingPreview}
            leadingIcon={<ArrowLeft className="h-4 w-4" />}
          >
            Back to cart
          </Button>
        </div>

        <div className="mb-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">Step 1 of 2</Badge>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-forest">
              Verify before placing
            </p>
          </div>
          <h1
            id="review-order-heading"
            className="mt-1.5 font-heading text-2xl font-bold tracking-tight text-charcoal md:text-4xl"
          >
            Review &amp; verify order
          </h1>
          <p className="mt-1.5 text-sm text-secondary">
            Check your items and delivery address, then tap Verify order to
            confirm live pricing, safety checks, and delivery ETA. No order is
            placed until you confirm in the next step.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6">
          <div className="min-w-0 space-y-4">
            <Card padding="lg" className="rounded-[18px] p-4 shadow-card md:rounded-[24px] md:p-6">
              <div className="flex items-center gap-3 border-b border-border-subtle pb-3.5">
                <RestaurantThumb
                  restaurantId={cart.restaurantId}
                  restaurantName={cart.restaurantName}
                />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-heading text-base font-bold text-charcoal md:text-lg">
                    {cart.restaurantName}
                  </h2>
                  <p className="text-xs text-secondary">
                    {effectiveRestaurantCity ? `${effectiveRestaurantCity} · ` : ""}
                    {cart.itemCount} {cart.itemCount === 1 ? "item" : "items"}
                  </p>
                </div>
              </div>

              <ul className="divide-y divide-border-subtle">
                {cart.items.map((item) => (
                  <li
                    key={item.dish_id}
                    className="flex items-start justify-between gap-3 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-charcoal">
                        {item.name} × {item.quantity}
                      </p>
                      <p className="mt-0.5 text-xs text-secondary tabular-nums">
                        {formatCurrency(item.unit_price)} each
                      </p>
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums text-charcoal">
                      {formatCurrency(item.line_total)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>

            <Card padding="lg" className="rounded-[18px] p-4 shadow-card md:rounded-[24px] md:p-6">
              <AddressSelectCard
                addresses={addresses}
                selectedAddressId={selectedAddressId}
                restaurantCity={effectiveRestaurantCity}
                cityMismatch={cityMismatch}
                onSelectAddress={onSelectAddress}
                onManageAddresses={onManageAddresses}
              />
            </Card>

            <div className="flex items-start gap-2.5 rounded-[14px] border border-border-subtle bg-subtle p-3.5 text-xs leading-relaxed text-secondary">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-forest"
                aria-hidden="true"
              />
              <p>
                Verification checks restaurant availability, delivery city match,
                diet &amp; allergen rules, exact delivery fee, and ETA.{" "}
                <strong className="text-charcoal">
                  Simulated ordering — no real payment is charged.
                </strong>
              </p>
            </div>
          </div>

          <BillDetailsCard
            mode="cart"
            subtotal={cart.subtotal}
            itemCount={cart.itemCount}
            ctaLabel={
              isCreatingPreview
                ? "Verifying..."
                : cityMismatch
                  ? "City mismatch"
                  : !selectedAddress
                    ? "Select address"
                    : "Verify order"
            }
            ctaLoading={isCreatingPreview || isCartSyncing}
            ctaDisabled={!canVerify}
            helperNote={
              cityMismatch
                ? "Choose a delivery address matching the restaurant's city to verify this order."
                : !selectedAddress
                  ? "Add and select a delivery address before verifying your order."
                  : "Verification locks in the server-checked total and reveals Place order in the next step."
            }
            onCtaClick={onCreatePreview}
          />
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="cart-page-heading" className="pb-16 lg:pb-0">
      <div className="mb-4 md:mb-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-forest md:text-[11px] md:tracking-[0.18em]">
          Your order
        </p>
        <h1
          id="cart-page-heading"
          className="mt-1 font-heading text-2xl font-bold tracking-tight text-charcoal md:mt-1.5 md:text-4xl"
        >
          Your cart
        </h1>
        <p className="mt-1 text-xs text-secondary md:mt-2 md:text-sm">
          Review your items and delivery address before verifying your order.
        </p>
      </div>

      {cartError && cart && cart.items.length > 0 ? (
        <div
          role="alert"
          className="mb-4 flex flex-col justify-between gap-3 rounded-[16px] border border-danger-border bg-danger-bg p-3.5 text-sm text-danger-fg sm:flex-row sm:items-center md:mb-5 md:p-4"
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
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Card padding="lg" className="space-y-4 rounded-[18px] p-4 md:rounded-[24px] md:p-6">
            <Skeleton className="h-6 w-44" />
            <Skeleton className="h-20 w-full" rounded="card" />
            <Skeleton className="h-20 w-full" rounded="card" />
          </Card>
          <Card padding="lg" className="space-y-4 rounded-[18px] p-4 md:rounded-[24px] md:p-6">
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
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6">
          <div className="min-w-0 space-y-4 md:space-y-5">
            <Card padding="lg" className="rounded-[18px] p-3.5 shadow-card md:rounded-[24px] md:p-6">
              <div className="mb-3 flex items-center justify-between gap-3 border-b border-border-subtle pb-3 md:mb-4 md:pb-4">
                <div className="flex min-w-0 items-center gap-3">
                  <RestaurantThumb
                    restaurantId={cart.restaurantId}
                    restaurantName={cart.restaurantName}
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-secondary">
                      Ordering from
                    </p>
                    <h2 className="truncate font-heading text-base font-bold text-charcoal md:text-xl">
                      {cart.restaurantName}
                    </h2>
                    {effectiveRestaurantCity ? (
                      <p className="text-xs text-secondary">
                        {effectiveRestaurantCity}
                      </p>
                    ) : null}
                  </div>
                </div>
                <p className="shrink-0 text-xs font-semibold text-secondary tabular-nums md:text-sm">
                  {cart.itemCount} {cart.itemCount === 1 ? "item" : "items"}
                </p>
              </div>

              <div className="space-y-2.5 md:space-y-3">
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

              <div className="mt-3.5 md:mt-5">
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

            <Card padding="lg" className="rounded-[18px] p-3.5 shadow-card md:rounded-[24px] md:p-6">
              <AddressSelectCard
                addresses={addresses}
                selectedAddressId={selectedAddressId}
                restaurantCity={effectiveRestaurantCity}
                cityMismatch={cityMismatch}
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
              isCartSyncing
                ? "Syncing..."
                : cityMismatch
                  ? "Fix address"
                  : "Review order"
            }
            ctaLoading={isCartSyncing}
            ctaDisabled={isCartSyncing || Boolean(pendingDishId) || cityMismatch}
            helperNote={
              cityMismatch
                ? "Your selected delivery address is in a different city than this restaurant. Select a matching address to review and verify your order."
                : undefined
            }
            onCtaClick={() => {
              if (onOpenReview) {
                onOpenReview();
              } else {
                onCreatePreview();
              }
            }}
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
