"use client";

import {
  ArrowRight,
  Info,
  Minus,
  Plus,
  ReceiptText,
  ShoppingBag,
} from "lucide-react";
import { VegIndicator, cn } from "@/components/ui";
import { formatCurrency } from "@/lib/format";
import type { CartItem } from "@/types/catalog";

export interface MenuCartRailProps {
  items: CartItem[];
  kitchenName?: string;
  selectedRestaurantId?: string;
  cartRestaurantId?: string;
  itemCount?: number;
  subtotal?: number;
  disabled?: boolean;
  pendingDishId?: string | null;
  pendingDishIds?: ReadonlySet<string>;
  isSyncing?: boolean;
  maxQuantity?: number;
  onIncrement?: (dishId: string, nextQuantity: number) => void;
  onDecrement?: (dishId: string, nextQuantity: number) => void;
  onViewCart?: () => void;
  onMobileCartOpen?: () => void;
  mobileCartOpen?: boolean;
  className?: string;
}

export function MenuCartRail({
  items,
  kitchenName,
  selectedRestaurantId,
  cartRestaurantId,
  itemCount: itemCountProp,
  subtotal: subtotalProp,
  disabled = false,
  pendingDishId = null,
  pendingDishIds,
  maxQuantity = 50,
  onIncrement,
  onDecrement,
  onViewCart,
  onMobileCartOpen,
  mobileCartOpen = false,
  className,
}: MenuCartRailProps) {
  const itemCount =
    itemCountProp ?? items.reduce((total, item) => total + item.quantity, 0);
  const subtotal =
    subtotalProp ?? items.reduce((total, item) => total + item.line_total, 0);
  const isEmpty = itemCount === 0 || items.length === 0;
  const itemLabel = `${itemCount} ${itemCount === 1 ? "item" : "items"}`;
  const hasDifferentRestaurant = Boolean(
    !isEmpty &&
      selectedRestaurantId &&
      cartRestaurantId &&
      selectedRestaurantId !== cartRestaurantId
  );

  return (
    <>
      <aside
        aria-label="Your cart"
        className={cn(
          "sticky top-24 max-h-[calc(100dvh-7.5rem)] flex-col overflow-hidden rounded-[24px] border border-border-subtle bg-surface shadow-card",
          className
        )}
      >
        <header
          data-surface="forest"
          className="flex shrink-0 items-center justify-between gap-3 bg-forest px-5 py-4 text-canvas"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-lime text-forest"
            >
              <ReceiptText className="h-5 w-5" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <p className="font-heading text-base font-bold leading-tight">
                Your order
              </p>
              {kitchenName ? (
                <p className="truncate text-xs text-mist">{kitchenName}</p>
              ) : null}
            </div>
          </div>
          <span
            aria-label={`${itemLabel} in cart`}
            className="inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-lime px-2 text-xs font-bold text-forest tabular-nums"
          >
            <span aria-hidden="true">{itemCount}</span>
          </span>
        </header>

        {hasDifferentRestaurant && kitchenName ? (
          <div className="flex items-start gap-2 border-b border-warning-border bg-warning-bg px-4 py-2.5 text-xs leading-relaxed text-warning-fg">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Your active cart is from{" "}
              <strong className="font-semibold">{kitchenName}</strong>. Complete
              or clear it before adding dishes from another kitchen.
            </span>
          </div>
        ) : null}

        {isEmpty ? (
          <div className="flex flex-col items-center px-6 py-10 text-center">
            <span
              aria-hidden="true"
              className="flex h-14 w-14 items-center justify-center rounded-full bg-subtle text-secondary"
            >
              <ShoppingBag className="h-6 w-6" strokeWidth={1.8} />
            </span>
            <p className="mt-4 font-heading text-base font-bold text-charcoal">
              Your cart is empty
            </p>
            <p className="mt-1 text-pretty text-sm leading-relaxed text-secondary">
              Add a dish from the menu and it will show up here.
            </p>
          </div>
        ) : (
          <>
            <ul className="min-h-0 flex-1 divide-y divide-border-subtle overflow-y-auto px-5">
              {items.map((item) => {
                const isItemUpdating = Boolean(
                  pendingDishIds?.has(item.dish_id) ||
                    pendingDishId === item.dish_id
                );
                const atMaxQuantity = item.quantity >= maxQuantity;

                return (
                  <li key={item.dish_id} className="py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-start gap-2">
                          <VegIndicator
                            type={item.veg_type}
                            showLabel={false}
                            className="mt-0.5"
                          />
                          <p className="text-pretty text-sm font-semibold leading-snug text-charcoal">
                            {item.name}
                          </p>
                        </div>
                        <p className="mt-1 pl-6 text-xs text-secondary">
                          {formatCurrency(item.unit_price)} each
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold tabular-nums text-charcoal">
                        {formatCurrency(item.line_total)}
                      </p>
                    </div>

                    <div
                      role="group"
                      aria-label={`Quantity for ${item.name}`}
                      aria-busy={isItemUpdating || undefined}
                      className={cn(
                        "mt-3 ml-6 inline-flex items-center rounded-[12px] border border-border-subtle bg-surface",
                        disabled && "opacity-75"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onDecrement?.(item.dish_id, item.quantity - 1)
                        }
                        disabled={disabled}
                        aria-label={
                          item.quantity === 1
                            ? `Remove ${item.name} from cart`
                            : `Decrease quantity of ${item.name} in cart`
                        }
                        className="flex h-11 w-11 items-center justify-center rounded-l-[12px] text-forest transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-forest disabled:cursor-not-allowed disabled:text-disabled-fg disabled:hover:bg-transparent"
                      >
                        <Minus aria-hidden="true" className="h-4 w-4" />
                      </button>
                      <span
                        aria-live="polite"
                        className="flex min-w-6 items-center justify-center px-0.5 text-center text-sm font-bold tabular-nums text-charcoal"
                      >
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onIncrement?.(item.dish_id, item.quantity + 1)
                        }
                        disabled={disabled || atMaxQuantity}
                        aria-label={`Increase quantity of ${item.name} in cart`}
                        className="flex h-11 w-11 items-center justify-center rounded-r-[12px] text-forest transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-forest disabled:cursor-not-allowed disabled:text-disabled-fg disabled:hover:bg-transparent"
                      >
                        <Plus aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="shrink-0 border-t border-border-subtle px-5 py-4">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-medium text-charcoal">
                  Subtotal
                  <span className="ml-1.5 text-xs font-normal text-secondary">
                    ({itemLabel})
                  </span>
                </span>
                <span
                  aria-live="polite"
                  className="font-heading text-xl font-bold tabular-nums text-charcoal"
                >
                  {formatCurrency(subtotal)}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-secondary">
                Subtotal before delivery fee. Delivery fee (₹30) and ETA are
                calculated at preview.
              </p>
              <button
                type="button"
                onClick={onViewCart}
                disabled={disabled}
                className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[12px] bg-forest px-5 text-sm font-semibold text-canvas transition-colors hover:bg-forest-deep active:bg-forest-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest disabled:cursor-not-allowed disabled:bg-disabled-bg disabled:text-disabled-fg"
              >
                Review cart
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          </>
        )}
      </aside>

      {/* Sticky mobile & tablet cart bar (z-40: above MobileBottomNav z-40 on mobile, below Dialog/Sheet z-50/z-60) */}
      {isEmpty ? null : (
        <div
          role="region"
          aria-label="Cart summary"
          data-surface="forest"
          className="tg-m-cartbar fixed inset-x-0 z-40 px-4 bottom-[calc(64px+env(safe-area-inset-bottom))] md:bottom-[calc(16px+env(safe-area-inset-bottom))] lg:hidden"
        >
          <div className="mx-auto flex max-w-md items-center justify-between gap-2.5 rounded-[14px] border border-forest-deep/30 bg-forest p-1.5 pl-3 text-canvas shadow-rail md:gap-3 md:rounded-[16px] md:p-2 md:pl-4">
            <div className="flex min-w-0 items-center gap-2.5 md:gap-3">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-lime text-forest md:h-9 md:w-9 md:rounded-[12px]"
              >
                <ShoppingBag className="h-4 w-4" strokeWidth={2} />
              </span>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-[12.5px] font-semibold tabular-nums md:text-sm">
                  {itemLabel} · {formatCurrency(subtotal)}
                </p>
                <p className="truncate text-[10.5px] text-mist md:text-xs">
                  {hasDifferentRestaurant && kitchenName
                    ? `${kitchenName} · Subtotal before delivery fee`
                    : "Subtotal before delivery fee"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onMobileCartOpen ?? onViewCart}
              disabled={disabled}
              aria-haspopup={onMobileCartOpen ? "dialog" : undefined}
              aria-expanded={onMobileCartOpen ? mobileCartOpen : undefined}
              className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1 rounded-[10px] bg-lime px-3 text-[12.5px] font-semibold text-forest transition-colors hover:bg-lime-deep active:bg-lime-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime disabled:cursor-not-allowed disabled:bg-disabled-bg disabled:text-disabled-fg md:min-h-11 md:gap-1.5 md:rounded-[12px] md:px-4 md:text-sm"
            >
              Review cart
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 md:h-4 md:w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
