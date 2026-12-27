"use client";

import { createElement, useEffect, useRef, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { VegIndicator, cn } from "@/components/ui";
import { getAllergenMeta, getDishGlyph } from "@/lib/catalog-meta";
import { getDishImage } from "@/lib/dish-images";
import { formatCurrency } from "@/lib/format";
import type { CartItem } from "@/types/catalog";

export interface DishThumbnailProps {
  name: string;
  vegType: string;
  /** Real dish image URL when provided by the backend. Omit when unavailable. */
  imageUrl?: string | null;
  className?: string;
}

export function DishThumbnail({
  name,
  vegType,
  imageUrl,
  className,
}: DishThumbnailProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgState, setImgState] = useState<{
    src: string;
    loaded: boolean;
    failed: boolean;
  } | null>(null);
  const mappedDishImage = imageUrl ? null : getDishImage(name);
  const resolvedSrc = imageUrl ?? mappedDishImage?.src ?? null;
  const objectPosition = mappedDishImage?.objectPosition;
  const scale = mappedDishImage?.scale;
  const transformOrigin = mappedDishImage?.transformOrigin;
  const isCurrentSrc = resolvedSrc !== null && imgState?.src === resolvedSrc;
  const loaded = isCurrentSrc ? imgState.loaded : false;
  const failed = isCurrentSrc ? imgState.failed : false;
  const showImage = Boolean(resolvedSrc && !failed);
  const FallbackIcon = getDishGlyph(name, vegType);

  useEffect(() => {
    if (!resolvedSrc || failed || loaded) return;
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setImgState({ src: resolvedSrc, loaded: true, failed: false });
    }
  }, [resolvedSrc, failed, loaded]);

  return (
    <div
      className={cn(
        "relative flex aspect-square h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-border-subtle bg-subtle text-forest",
        className
      )}
      aria-hidden="true"
    >
      {showImage ? (
        <>
          {!loaded && (
            <div className="tg-skeleton absolute inset-0" aria-hidden="true" />
          )}
          {/* Using native img so unconfigured external/local URLs fail gracefully without Next domain config errors */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            key={resolvedSrc ?? "none"}
            src={resolvedSrc ?? undefined}
            alt=""
            onLoad={() => {
              if (resolvedSrc) {
                setImgState({ src: resolvedSrc, loaded: true, failed: false });
              }
            }}
            onError={() => {
              if (resolvedSrc) {
                setImgState({ src: resolvedSrc, loaded: false, failed: true });
              }
            }}
            style={{
              ...(objectPosition ? { objectPosition } : undefined),
              ...(scale ? { transform: `scale(${scale})` } : undefined),
              ...(transformOrigin ? { transformOrigin } : undefined),
            }}
            className={cn(
              "h-full w-full object-cover transition-opacity duration-200",
              loaded ? "opacity-100" : "opacity-0"
            )}
          />
        </>
      ) : (
        createElement(FallbackIcon, { className: "h-5 w-5", strokeWidth: 1.8 })
      )}
    </div>
  );
}

export interface CartItemRowProps {
  item: CartItem;
  /** Optional real image URL slot for future backend image support. */
  imageUrl?: string | null;
  isUpdating?: boolean;
  disabled?: boolean;
  maxQuantity?: number;
  onIncrement: (dishId: string, nextQuantity: number) => void;
  onDecrement: (dishId: string, nextQuantity: number) => void;
  onRequestRemove: (item: CartItem) => void;
}

export function CartItemRow({
  item,
  imageUrl,
  isUpdating = false,
  disabled = false,
  maxQuantity = 50,
  onIncrement,
  onDecrement,
  onRequestRemove,
}: CartItemRowProps) {
  const atMaxQuantity = item.quantity >= maxQuantity;
  const allergens = item.allergens ?? [];

  return (
    <div className="rounded-[14px] border border-border-subtle bg-surface p-3 transition-colors md:rounded-[16px] md:p-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex min-w-0 items-start gap-3 md:gap-3.5">
          <DishThumbnail
            name={item.name}
            vegType={item.veg_type}
            imageUrl={imageUrl}
            className="h-12 w-12 rounded-[10px] md:h-14 md:w-14 md:rounded-[12px]"
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-1.5 md:items-center md:gap-2">
              <VegIndicator type={item.veg_type} showLabel={false} className="mt-0.5 shrink-0 md:mt-0" />
              <h3 className="text-balance font-heading text-[14px] font-bold leading-snug text-charcoal md:text-base">
                {item.name}
              </h3>
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-secondary">
              <span className="tabular-nums">{formatCurrency(item.unit_price)} each</span>
              <span className="sm:hidden text-border-subtle">·</span>
              <span className="sm:hidden font-bold tabular-nums text-charcoal">
                {formatCurrency(item.line_total)}
              </span>
            </div>

            {allergens.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-secondary">
                  Allergens:
                </span>
                {allergens.map((allergen) => {
                  const meta = getAllergenMeta(allergen);
                  return (
                    <span
                      key={allergen}
                      className="inline-flex h-5 items-center rounded-full border border-border-subtle bg-subtle px-1.5 text-[10px] font-medium text-charcoal md:px-2 md:text-[11px]"
                    >
                      {meta.label}
                    </span>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pl-[60px] sm:shrink-0 sm:justify-end sm:gap-3 sm:pl-0">
          <div
            role="group"
            aria-label={`Quantity for ${item.name}`}
            aria-busy={isUpdating || undefined}
            className={cn(
              "inline-flex h-9 w-[6.5rem] shrink-0 items-center justify-between overflow-hidden rounded-[10px] border border-border-subtle bg-success-bg md:h-11 md:w-[7.75rem] md:rounded-[12px]",
              disabled && "opacity-75"
            )}
          >
            <button
              type="button"
              onClick={() => onDecrement(item.dish_id, item.quantity - 1)}
              disabled={disabled}
              aria-label={
                item.quantity === 1
                  ? `Remove ${item.name} from cart`
                  : `Decrease quantity of ${item.name}`
              }
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-l-[9px] text-forest transition-colors hover:bg-[#d6e9dc] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-forest disabled:cursor-not-allowed disabled:text-disabled-fg disabled:hover:bg-transparent md:h-[42px] md:w-11 md:rounded-l-[11px]"
            >
              <Minus className="h-3.5 w-3.5 md:h-4 md:w-4" aria-hidden="true" />
            </button>

            <span
              aria-live="polite"
              className="flex min-w-5 items-center justify-center px-0.5 text-center text-xs font-bold tabular-nums text-forest md:min-w-6 md:text-sm"
            >
              {item.quantity}
            </span>

            <button
              type="button"
              onClick={() => onIncrement(item.dish_id, item.quantity + 1)}
              disabled={disabled || atMaxQuantity}
              aria-label={`Increase quantity of ${item.name}`}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-r-[9px] text-forest transition-colors hover:bg-[#d6e9dc] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-forest disabled:cursor-not-allowed disabled:text-disabled-fg disabled:hover:bg-transparent md:h-[42px] md:w-11 md:rounded-r-[11px]"
            >
              <Plus className="h-3.5 w-3.5 md:h-4 md:w-4" aria-hidden="true" />
            </button>
          </div>

          <p className="hidden min-w-16 text-right font-heading text-base font-bold tabular-nums text-charcoal sm:block">
            {formatCurrency(item.line_total)}
          </p>

          <button
            type="button"
            onClick={() => onRequestRemove(item)}
            disabled={disabled}
            aria-label={`Remove ${item.name} from cart`}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-danger-fg transition-colors hover:bg-danger-bg focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-danger disabled:cursor-not-allowed disabled:text-disabled-fg disabled:hover:bg-transparent md:h-11 md:w-11 md:rounded-[12px]"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
