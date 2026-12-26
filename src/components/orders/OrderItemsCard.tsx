"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ShoppingBag, UtensilsCrossed } from "lucide-react";
import { cn } from "@/components/ui";
import { getDishImage } from "@/lib/dish-images";
import { formatCurrency } from "@/lib/format";

export type OrderItemSummary = {
  id: string;
  dish_id: string;
  dish_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
};

function OrderItemThumbnail({ dishName }: { dishName: string }) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgState, setImgState] = useState<{
    src: string;
    loaded: boolean;
    failed: boolean;
  } | null>(null);

  const dishImage = getDishImage(dishName);
  const dishSrc = dishImage?.src ?? null;
  const isCurrentSrc = dishSrc !== null && imgState?.src === dishSrc;
  const loaded = isCurrentSrc ? imgState.loaded : false;
  const failed = isCurrentSrc ? imgState.failed : false;
  const showPhoto = Boolean(dishSrc && !failed);

  useEffect(() => {
    if (!dishSrc || failed || loaded) return;
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setImgState({ src: dishSrc, loaded: true, failed: false });
    }
  }, [dishSrc, failed, loaded]);

  return (
    <div
      className="relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-border-subtle bg-subtle text-forest sm:size-16"
      aria-hidden={!showPhoto || undefined}
    >
      {showPhoto && dishImage ? (
        <>
          {!loaded ? (
            <div aria-hidden="true" className="tg-skeleton absolute inset-0" />
          ) : null}
          <Image
            ref={imgRef}
            key={dishImage.src}
            src={dishImage.src}
            alt={dishImage.alt}
            fill
            sizes="64px"
            onLoad={() =>
              setImgState({
                src: dishImage.src,
                loaded: true,
                failed: false,
              })
            }
            onError={() =>
              setImgState({
                src: dishImage.src,
                loaded: false,
                failed: true,
              })
            }
            style={{
              ...(dishImage.objectPosition
                ? { objectPosition: dishImage.objectPosition }
                : undefined),
              ...(dishImage.scale
                ? { transform: `scale(${dishImage.scale})` }
                : undefined),
              ...(dishImage.transformOrigin
                ? { transformOrigin: dishImage.transformOrigin }
                : undefined),
            }}
            className={cn(
              "object-cover transition-opacity duration-200",
              loaded ? "opacity-100" : "opacity-0"
            )}
          />
        </>
      ) : (
        <UtensilsCrossed aria-hidden="true" className="size-5" strokeWidth={1.8} />
      )}
    </div>
  );
}

export interface OrderItemsCardProps {
  items?: OrderItemSummary[];
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
}

export function OrderItemsCard({
  items,
  subtotal,
  deliveryFee,
  totalAmount,
}: OrderItemsCardProps) {
  const safeItems = items ?? [];
  const totalQuantity = safeItems.reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0
  );

  return (
    <section
      aria-labelledby="order-items-heading"
      className="rounded-[16px] border border-border-subtle bg-surface p-3.5 shadow-card md:rounded-[24px] md:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-forest">
            Order items
          </p>
          <h2
            id="order-items-heading"
            className="mt-1.5 text-balance font-heading text-xl font-bold tracking-tight text-charcoal sm:text-2xl"
          >
            Items in your order
          </h2>
          <p className="mt-1.5 text-pretty text-sm text-secondary">
            Dishes, quantities, and prices recorded when your order was placed.
          </p>
        </div>

        <p className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-semibold text-charcoal tabular-nums">
          <ShoppingBag aria-hidden="true" className="size-3.5 text-forest" />
          {totalQuantity} {totalQuantity === 1 ? "item" : "items"}
        </p>
      </div>

      {safeItems.length === 0 ? (
        <p className="mt-6 rounded-[16px] border border-dashed border-border-subtle bg-canvas/60 px-4 py-5 text-sm text-secondary">
          No item details were returned for this order. Tap Refresh tracking to
          load your order items.
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-border-subtle border-t border-border-subtle">
          {safeItems.map((item) => {
            const lineTotal =
              Number.isFinite(item.line_total)
                ? item.line_total
                : Number(item.quantity) * Number(item.unit_price);

            return (
              <li
                key={item.id}
                className="flex items-start justify-between gap-4 py-4 sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <OrderItemThumbnail dishName={item.dish_name} />

                  <div className="min-w-0 flex-1">
                    <h3 className="text-pretty font-heading text-[15px] font-bold leading-snug text-charcoal sm:text-base">
                      {item.dish_name}
                    </h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-secondary">
                      <span className="inline-flex items-center rounded-full bg-lime-soft px-2 py-0.5 font-semibold text-forest tabular-nums">
                        Qty {item.quantity}
                      </span>
                      <span className="tabular-nums">
                        {formatCurrency(item.unit_price)} each
                      </span>
                    </div>
                  </div>
                </div>

                <p className="shrink-0 pt-0.5 text-right font-heading text-[15px] font-bold tabular-nums text-charcoal sm:pt-0 sm:text-base">
                  {formatCurrency(lineTotal)}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      <dl className="mt-5 space-y-2.5 rounded-[16px] border border-border-subtle bg-canvas p-4 text-sm sm:p-5">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-secondary">Subtotal</dt>
          <dd className="font-semibold tabular-nums text-charcoal">
            {formatCurrency(subtotal, { showDecimals: true })}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-secondary">Delivery fee</dt>
          <dd className="font-semibold tabular-nums text-charcoal">
            {formatCurrency(deliveryFee, { showDecimals: true })}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-border-subtle pt-3 text-base">
          <dt className="font-heading font-bold text-charcoal">Total paid</dt>
          <dd className="font-heading font-extrabold tabular-nums text-forest">
            {formatCurrency(totalAmount, { showDecimals: true })}
          </dd>
        </div>
      </dl>
    </section>
  );
}
