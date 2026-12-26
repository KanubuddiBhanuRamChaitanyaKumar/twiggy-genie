"use client";

import { createElement, useEffect, useRef } from "react";
import {
  ArrowRight,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  X,
} from "lucide-react";
import { VegIndicator, cn } from "@/components/ui";
import { getDishGlyph } from "@/lib/catalog-meta";
import { getDishImage } from "@/lib/dish-images";
import { formatCurrency } from "@/lib/format";
import type { Cart, Dish } from "@/types/catalog";

const FLAT_DELIVERY_FEE_INR = 30;

export interface MobileCartSheetProps {
  open: boolean;
  onClose: () => void;
  cart: Cart | null;
  suggestions?: Dish[];
  orderingClosed?: boolean;
  pendingDishId?: string | null;
  pendingDishIds?: ReadonlySet<string>;
  isSyncing?: boolean;
  isCreatingPreview?: boolean;
  maxQuantity?: number;
  onIncrement: (dishId: string, nextQuantity: number) => void;
  onDecrement: (dishId: string, nextQuantity: number) => void;
  onAddDish: (dish: Dish) => void;
  onBrowseMenu: () => void;
  onReviewOrder: () => void;
}

/**
 * Approved v0 mobile-only (< 768px) full-height cart sheet wired strictly to
 * real production cart state, pricing (₹30 flat delivery fee, ₹0 tax), and
 * the existing order preview/confirmation checkout flow.
 *
 * Intentionally omits prototype-only fake discounts ("Twiggy Treats"), fake
 * payment labels ("UPI · Google Pay"), and unpersisted note/cutlery toggles.
 */
export function MobileCartSheet({
  open,
  onClose,
  cart,
  suggestions = [],
  orderingClosed = false,
  pendingDishId = null,
  pendingDishIds,
  isSyncing = false,
  isCreatingPreview = false,
  maxQuantity = 50,
  onIncrement,
  onDecrement,
  onAddDish,
  onBrowseMenu,
  onReviewOrder,
}: MobileCartSheetProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const items = cart?.items ?? [];
  const itemCount =
    cart?.itemCount ?? items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal =
    cart?.subtotal ?? items.reduce((sum, item) => sum + item.line_total, 0);
  const isEmpty = itemCount === 0 || items.length === 0;
  const itemLabel = `${itemCount} ${itemCount === 1 ? "item" : "items"}`;
  const estimatedTotal = Number((subtotal + FLAT_DELIVERY_FEE_INR).toFixed(2));

  useEffect(() => {
    if (!open) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [open]);

  if (!open) return null;

  const cartDishIds = new Set(items.map((item) => item.dish_id));
  const mealDishes = suggestions
    .filter((dish) => !cartDishIds.has(dish.id))
    .slice()
    .sort((a, b) => Number(b.rating) - Number(a.rating))
    .slice(0, 8);

  const isCtaDisabled =
    isSyncing || isCreatingPreview || Boolean(pendingDishId);

  return (
    <div
      className="tg-m-only tg-sheet-backdrop"
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mobile-cart-sheet-title"
        className="tg-sheet"
        onClick={(event) => event.stopPropagation()}
      >
        <span aria-hidden="true" className="tg-sheet__grabber" />

        <header className="tg-sheet__head">
          <div className="min-w-0">
            <h2 id="mobile-cart-sheet-title" className="tg-sheet__title">
              Your cart
            </h2>
            <p className="tg-sheet__sub">
              {isEmpty
                ? "Nothing here yet"
                : `${cart?.restaurantName ?? "Twiggy Genie"} · ${itemLabel}`}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="tg-sheet__close focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
          >
            <X aria-hidden="true" className="h-[18px] w-[18px]" />
          </button>
        </header>

        {isEmpty ? (
          <div className="tg-sheet__scroll">
            <div className="flex flex-col items-center rounded-[16px] border border-border-subtle bg-surface px-4 py-8 text-center">
              <span
                aria-hidden="true"
                className="flex h-12 w-12 items-center justify-center rounded-full bg-subtle text-secondary"
              >
                <ShoppingBag className="h-5 w-5" strokeWidth={1.8} />
              </span>
              <p className="mt-3 font-heading text-[15px] font-extrabold text-charcoal">
                Your cart is empty
              </p>
              <p className="mt-1 max-w-[220px] text-xs leading-relaxed text-secondary">
                Add a dish from the menu and it will show up here.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onBrowseMenu();
                }}
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-[12px] bg-forest px-5 text-sm font-bold text-canvas"
              >
                Browse the menu
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="tg-sheet__scroll">
              <p className="tg-cart-save">
                <ShieldCheck
                  aria-hidden="true"
                  className="h-[15px] w-[15px] shrink-0"
                />
                <span>
                  <strong>₹0 tax</strong> · Flat ₹30 delivery · Diet &amp;
                  allergen checks active
                </span>
              </p>

              <section
                aria-labelledby="mobile-cart-order-heading"
                className="tg-cart-card"
              >
                <div className="tg-cart-card__head">
                  <h3
                    id="mobile-cart-order-heading"
                    className="tg-cart-card__title"
                  >
                    Your order
                  </h3>
                  <span className="tg-cart-card__meta">{itemLabel}</span>
                </div>

                <ul className="mt-0.5 list-none p-0">
                  {items.map((item) => {
                    const isItemUpdating = Boolean(
                      pendingDishIds?.has(item.dish_id) ||
                        pendingDishId === item.dish_id
                    );
                    const atMax = item.quantity >= maxQuantity;

                    return (
                      <li key={item.dish_id} className="tg-cart-item">
                        <div className="min-w-0">
                          <div className="flex items-start gap-1.5">
                            <VegIndicator
                              type={item.veg_type}
                              showLabel={false}
                              className="mt-0.5 shrink-0"
                            />
                            <p className="text-[13px] font-semibold leading-snug text-charcoal">
                              {item.name}
                            </p>
                          </div>
                          <p className="mt-0.5 pl-6 text-[11px] text-secondary">
                            {formatCurrency(item.unit_price)} each
                          </p>
                        </div>

                        <div
                          role="group"
                          aria-label={`Quantity for ${item.name}`}
                          aria-busy={isItemUpdating || undefined}
                          className="tg-cart-item__stepper"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onDecrement(item.dish_id, item.quantity - 1)
                            }
                            aria-label={
                              item.quantity === 1
                                ? `Remove ${item.name} from cart`
                                : `Decrease quantity of ${item.name} in cart`
                            }
                            className="rounded-l-[10px]"
                          >
                            <Minus
                              aria-hidden="true"
                              className="h-[14px] w-[14px]"
                            />
                          </button>
                          <span aria-live="polite">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() =>
                              onIncrement(item.dish_id, item.quantity + 1)
                            }
                            disabled={atMax}
                            aria-label={`Increase quantity of ${item.name} in cart`}
                            className="rounded-r-[10px]"
                          >
                            <Plus
                              aria-hidden="true"
                              className="h-[14px] w-[14px]"
                            />
                          </button>
                        </div>

                        <p className="min-w-[46px] text-right leading-tight">
                          {item.quantity > 1 ? (
                            <span className="block text-[10.5px] text-secondary tabular-nums">
                              {formatCurrency(item.unit_price)}
                            </span>
                          ) : null}
                          <strong className="block text-[13px] font-bold text-charcoal tabular-nums">
                            {formatCurrency(item.line_total)}
                          </strong>
                        </p>
                      </li>
                    );
                  })}
                </ul>

                <div className="tg-cart-chips">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onBrowseMenu();
                    }}
                    className="tg-cart-chip"
                  >
                    <Plus
                      aria-hidden="true"
                      className="h-[14px] w-[14px] text-forest"
                    />
                    Add dishes
                  </button>
                </div>
              </section>

              {mealDishes.length > 0 && !orderingClosed ? (
                <section
                  aria-labelledby="mobile-cart-meal-heading"
                  className="tg-cart-card"
                >
                  <h3
                    id="mobile-cart-meal-heading"
                    className="tg-cart-card__kicker"
                  >
                    Complete your meal
                  </h3>
                  <ul className="tg-meal-rail">
                    {mealDishes.map((dish) => {
                      const img = getDishImage(dish.name);
                      const Glyph = getDishGlyph(dish.name, dish.veg_type);

                      return (
                        <li key={dish.id} className="tg-meal-card">
                          <div className="tg-meal-card__tile">
                            {img ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={img.src}
                                alt={img.alt}
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              createElement(Glyph, {
                                className: "h-7 w-7",
                                strokeWidth: 1.7,
                              })
                            )}
                            <button
                              type="button"
                              onClick={() => onAddDish(dish)}
                              aria-label={`Add ${dish.name} for ${formatCurrency(dish.price)}`}
                              className="tg-meal-card__add"
                            >
                              <Plus
                                aria-hidden="true"
                                className="h-4 w-4"
                              />
                            </button>
                          </div>
                          <div className="mt-1.5 flex items-start gap-1">
                            <VegIndicator
                              type={dish.veg_type}
                              showLabel={false}
                              className="mt-0.5 shrink-0"
                            />
                            <p
                              className="line-clamp-2 text-[11.5px] font-semibold leading-snug text-charcoal"
                              title={dish.name}
                            >
                              {dish.name}
                            </p>
                          </div>
                          <p className="mt-0.5 pl-5 text-xs font-bold tabular-nums text-charcoal">
                            {formatCurrency(dish.price)}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : null}

              <section
                aria-labelledby="mobile-cart-bill-heading"
                className="tg-cart-card"
              >
                <h3
                  id="mobile-cart-bill-heading"
                  className="tg-cart-card__title"
                >
                  Bill details
                </h3>
                <dl className="mt-2.5 space-y-1.5 text-xs">
                  <div className="flex items-baseline justify-between gap-2 text-secondary">
                    <dt>Item total ({itemLabel})</dt>
                    <dd className="font-semibold tabular-nums text-charcoal">
                      {formatCurrency(subtotal)}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 text-secondary">
                    <dt>Delivery fee</dt>
                    <dd className="font-semibold tabular-nums text-charcoal">
                      {formatCurrency(FLAT_DELIVERY_FEE_INR)}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 text-secondary">
                    <dt>Taxes</dt>
                    <dd className="font-semibold tabular-nums text-charcoal">
                      ₹0
                    </dd>
                  </div>
                </dl>
                <div className="mt-2.5 flex items-baseline justify-between gap-2 border-t border-dashed border-border-subtle pt-2.5 text-[13px] font-bold text-charcoal">
                  <span>Estimated total</span>
                  <strong className="font-heading text-[17px] font-extrabold tabular-nums">
                    {formatCurrency(estimatedTotal)}
                  </strong>
                </div>
                <p className="mt-1 text-[10.5px] leading-snug text-secondary">
                  Final ETA, delivery address, and explicit order confirmation
                  are verified in the next step.
                </p>
              </section>
            </div>

            <footer className="tg-paybar">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 leading-tight">
                  <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-secondary">
                    Estimated total
                  </p>
                  <p className="font-heading text-lg font-extrabold tabular-nums text-charcoal">
                    {formatCurrency(estimatedTotal)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isCtaDisabled}
                  onClick={() => {
                    onClose();
                    onReviewOrder();
                  }}
                  className={cn(
                    "tg-paybar__cta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
                  )}
                >
                  <span>
                    {isCreatingPreview
                      ? "Preparing..."
                      : isSyncing
                        ? "Syncing..."
                        : "Checkout"}
                  </span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
