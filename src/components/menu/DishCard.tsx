"use client";

import Image from "next/image";
import {
  Clock,
  Flame,
  Minus,
  Plus,
  Sprout,
  Star,
  Store,
} from "lucide-react";
import { createElement, useEffect, useRef, useState } from "react";
import { VegIndicator, cn } from "@/components/ui";
import {
  getAllergenMeta,
  getDishGlyph,
  getSpiceLabel,
} from "@/lib/catalog-meta";
import { getDishImage } from "@/lib/dish-images";
import { formatCurrency, formatRating } from "@/lib/format";
import type { Dish } from "@/types/catalog";

export interface DishCardProps {
  dish: Dish;
  cuisine?: string;
  quantity?: number;
  orderingClosed?: boolean;
  disabled?: boolean;
  isUpdating?: boolean;
  maxQuantity?: number;
  onAdd?: (dish: Dish) => void;
  onIncrement?: (dish: Dish) => void;
  onDecrement?: (dish: Dish) => void;
  className?: string;
}

const SPICE_SCALE = [1, 2, 3, 4, 5] as const;

export function DishCard({
  dish,
  cuisine,
  quantity = 0,
  orderingClosed = false,
  disabled = false,
  isUpdating = false,
  maxQuantity = 50,
  onAdd,
  onIncrement,
  onDecrement,
  className,
}: DishCardProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgState, setImgState] = useState<{
    src: string;
    loaded: boolean;
    failed: boolean;
  } | null>(null);
  const iconProps = { className: "h-6 w-6", strokeWidth: 1.8 };
  const Glyph = getDishGlyph(dish.name, dish.veg_type, cuisine);
  const dishImage = getDishImage(dish.name);
  const dishSrc = dishImage?.src ?? null;
  const isCurrentSrc = dishSrc !== null && imgState?.src === dishSrc;
  const imgLoaded = isCurrentSrc ? imgState.loaded : false;
  const imgFailed = isCurrentSrc ? imgState.failed : false;
  const showPhoto = Boolean(dishSrc && !imgFailed);

  useEffect(() => {
    if (!dishSrc || imgFailed || imgLoaded) return;
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setImgState({ src: dishSrc, loaded: true, failed: false });
    }
  }, [dishSrc, imgFailed, imgLoaded]);
  const inCart = !orderingClosed && quantity > 0;
  const rating = formatRating(dish.rating);
  const spiceLevel = Math.min(5, Math.max(0, Math.round(dish.spice_level)));
  const spiceLabel = getSpiceLabel(spiceLevel);
  const allergens = dish.allergens ?? [];
  const nameId = `dish-${dish.id}-name`;
  const closedNoteId = `dish-${dish.id}-closed`;
  const atMaxQuantity = quantity >= maxQuantity;

  return (
    <>
      {/* Phone-only compact v0 horizontal dish row (< 768px) */}
      <article
        aria-labelledby={`dish-${dish.id}-mobile-name`}
        className="tg-m-only tg-m-dish"
      >
        <div className="tg-m-dish__main">
          <div className="tg-m-dish__head">
            <h3 id={`dish-${dish.id}-mobile-name`} className="tg-m-dish__name">
              {dish.name}
            </h3>
            <span
              className="tg-m-dish__rating"
              aria-label={`Rated ${rating} out of 5`}
            >
              <Star
                aria-hidden="true"
                className="h-[10px] w-[10px] fill-rating text-rating"
              />
              <span aria-hidden="true">{rating}</span>
            </span>
          </div>

          <div className="tg-m-dish__pricerow">
            <span className="tg-m-dish__price">
              {formatCurrency(dish.price)}
            </span>
            <VegIndicator type={dish.veg_type} />
            {dish.jain_friendly ? (
              <span className="tg-m-dish__jain">
                <Sprout aria-hidden="true" className="h-[10px] w-[10px]" />
                Jain-friendly
              </span>
            ) : null}
          </div>

          <div className="tg-m-dish__meta">
            <span
              role="img"
              aria-label={`Spice level ${spiceLevel} of 5, ${spiceLabel}`}
            >
              <Flame
                aria-hidden="true"
                className={cn(
                  "h-[11px] w-[11px] shrink-0",
                  spiceLevel > 0 ? "text-spice" : "text-secondary"
                )}
                strokeWidth={2}
              />
              <strong aria-hidden="true">{spiceLabel}</strong>
            </span>
            <span>
              <Clock aria-hidden="true" className="h-[11px] w-[11px] shrink-0" />
              {dish.prep_minutes} min
            </span>
            <span>
              Allergens:{" "}
              <strong>
                {allergens.length > 0
                  ? allergens.map((a) => getAllergenMeta(a).label).join(", ")
                  : "None listed"}
              </strong>
            </span>
          </div>
        </div>

        <div className="tg-m-dish__side">
          <div
            className="tg-m-dish__tile"
            aria-hidden={!showPhoto || undefined}
          >
            {showPhoto && dishImage ? (
              <>
                {!imgLoaded ? (
                  <div
                    aria-hidden="true"
                    className="tg-skeleton absolute inset-0"
                  />
                ) : null}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={dishImage.src}
                  alt={dishImage.alt}
                  loading="lazy"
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
                    "h-full w-full object-cover transition-opacity duration-200",
                    imgLoaded
                      ? orderingClosed
                        ? "opacity-75 grayscale-[0.45]"
                        : "opacity-100"
                      : "opacity-0"
                  )}
                />
              </>
            ) : (
              createElement(Glyph, { className: "h-6 w-6", strokeWidth: 1.7 })
            )}
          </div>

          {orderingClosed ? (
            <button
              type="button"
              disabled
              aria-describedby={`dish-${dish.id}-mobile-closed`}
              className="tg-m-dish__add"
            >
              <Plus aria-hidden="true" className="h-[13px] w-[13px]" />
              Add
            </button>
          ) : inCart ? (
            <div
              role="group"
              aria-label={`Quantity for ${dish.name}`}
              aria-busy={isUpdating || undefined}
              className="tg-m-dish__stepper"
            >
              <button
                type="button"
                onClick={() => onDecrement?.(dish)}
                disabled={disabled}
                aria-label={
                  quantity === 1
                    ? `Remove ${dish.name} from cart`
                    : `Remove one ${dish.name}`
                }
                className="rounded-l-[10px]"
              >
                <Minus aria-hidden="true" className="h-[14px] w-[14px]" />
              </button>
              <span aria-live="polite">{quantity}</span>
              <button
                type="button"
                onClick={() => onIncrement?.(dish)}
                disabled={disabled || atMaxQuantity}
                aria-label={`Add one more ${dish.name}`}
                className="rounded-r-[10px]"
              >
                <Plus aria-hidden="true" className="h-[14px] w-[14px]" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onAdd?.(dish)}
              disabled={disabled}
              aria-busy={isUpdating || undefined}
              aria-label={`Add ${dish.name} to cart`}
              className="tg-m-dish__add focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
            >
              <Plus aria-hidden="true" className="h-[13px] w-[13px]" />
              Add
            </button>
          )}
        </div>

        {orderingClosed ? (
          <p id={`dish-${dish.id}-mobile-closed`} className="tg-m-dish__closed">
            <Store
              aria-hidden="true"
              className="h-[13px] w-[13px] shrink-0 text-charcoal"
            />
            <span>
              <strong className="font-semibold text-charcoal">
                Kitchen closed.
              </strong>{" "}
              Browse now and order when it reopens.
            </span>
          </p>
        ) : null}
      </article>

      {/* Tablet & desktop full card (>= 768px) — preserved verbatim */}
      <article
        aria-labelledby={nameId}
        className={cn(
          "hidden h-full min-w-0 flex-col rounded-[16px] border border-border-subtle bg-surface p-4 shadow-card transition-shadow duration-200 sm:p-5 md:flex",
          orderingClosed ? "bg-surface" : "hover:shadow-lift",
          className
        )}
      >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            "relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-border-subtle sm:h-[72px] sm:w-[72px]",
            orderingClosed ? "bg-subtle text-secondary" : "bg-subtle text-forest"
          )}
          aria-hidden={!showPhoto || undefined}
        >
          {showPhoto && dishImage ? (
            <>
              {!imgLoaded ? (
                <div
                  aria-hidden="true"
                  className="tg-skeleton absolute inset-0"
                />
              ) : null}
              <Image
                ref={imgRef}
                key={dishImage.src}
                src={dishImage.src}
                alt={dishImage.alt}
                fill
                loading="lazy"
                sizes="72px"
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
                  imgLoaded
                    ? orderingClosed
                      ? "opacity-75 grayscale-[0.45]"
                      : "opacity-100"
                    : "opacity-0"
                )}
              />
            </>
          ) : (
            createElement(Glyph, iconProps)
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h3
            id={nameId}
            className="text-balance font-heading text-base font-bold leading-snug tracking-tight text-charcoal sm:text-lg"
          >
            {dish.name}
          </h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <VegIndicator type={dish.veg_type} />
            {dish.jain_friendly ? <JainBadge /> : null}
          </div>
        </div>

        <p
          aria-label={`Rated ${rating} out of 5`}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-[8px] bg-subtle px-2 text-sm font-semibold text-charcoal"
        >
          <Star
            aria-hidden="true"
            className="h-3.5 w-3.5 fill-rating text-rating"
          />
          <span aria-hidden="true">{rating}</span>
        </p>
      </div>

      <div className="mt-4 space-y-2.5 rounded-[12px] bg-subtle px-3 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div
            role="img"
            aria-label={`Spice level ${spiceLevel} of 5, ${spiceLabel}`}
            className="flex items-center gap-1.5"
          >
            <Flame
              aria-hidden="true"
              className={cn(
                "h-4 w-4 shrink-0",
                spiceLevel > 0 ? "text-spice" : "text-secondary"
              )}
              strokeWidth={2}
            />
            <span
              aria-hidden="true"
              className="text-xs font-medium text-secondary"
            >
              Spice
            </span>
            <span aria-hidden="true" className="flex items-center gap-1">
              {SPICE_SCALE.map((pip) => (
                <span
                  key={pip}
                  className={cn(
                    "h-1.5 w-3 rounded-full",
                    pip <= spiceLevel ? "bg-spice" : "bg-charcoal/15"
                  )}
                />
              ))}
            </span>
            <span
              aria-hidden="true"
              className="text-xs font-semibold text-charcoal"
            >
              {spiceLabel}
            </span>
          </div>

          <p className="inline-flex items-center gap-1.5 text-xs text-secondary">
            <Clock aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>
              <span className="font-semibold text-charcoal">
                {dish.prep_minutes} min
              </span>{" "}
              prep
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-charcoal/10 pt-2.5">
          <span className="mr-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-secondary">
            Allergens
          </span>
          {allergens.length > 0 ? (
            allergens.map((allergen) => (
              <AllergenChip key={allergen} allergen={allergen} />
            ))
          ) : (
            <span className="inline-flex h-6 items-center rounded-full border border-border-subtle bg-surface px-2 text-xs font-medium text-secondary">
              None listed
            </span>
          )}
        </div>
      </div>

      <div className="mt-auto pt-4">
        {orderingClosed ? (
          <p
            id={closedNoteId}
            className="mb-3 flex items-start gap-2 rounded-[12px] bg-subtle px-3 py-2 text-xs leading-relaxed text-secondary"
          >
            <Store
              aria-hidden="true"
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-charcoal"
            />
            <span>
              <span className="font-semibold text-charcoal">
                Kitchen closed.
              </span>{" "}
              Browse now and order when it reopens.
            </span>
          </p>
        ) : null}

        <div className="flex items-center justify-between gap-3">
          <p className="font-heading text-xl font-bold tracking-tight text-charcoal tabular-nums">
            {formatCurrency(dish.price)}
          </p>

          {orderingClosed ? (
            <button
              type="button"
              disabled
              aria-describedby={closedNoteId}
              className="inline-flex h-11 w-[7.75rem] shrink-0 cursor-not-allowed items-center justify-center gap-1.5 rounded-[12px] border border-border-subtle bg-subtle px-4 text-sm font-semibold text-secondary"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              Add
            </button>
          ) : inCart ? (
            <div
              role="group"
              aria-label={`Quantity for ${dish.name}`}
              aria-busy={isUpdating || undefined}
              className={cn(
                "inline-flex h-11 w-[7.75rem] shrink-0 items-center justify-between overflow-hidden rounded-[12px] border border-forest/20 bg-surface",
                disabled && "opacity-75"
              )}
            >
              <button
                type="button"
                onClick={() => onDecrement?.(dish)}
                disabled={disabled}
                aria-label={
                  quantity === 1
                    ? `Remove ${dish.name} from cart`
                    : `Remove one ${dish.name}`
                }
                className="flex h-[42px] w-11 shrink-0 items-center justify-center rounded-l-[11px] text-forest transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-forest disabled:cursor-not-allowed disabled:text-disabled-fg disabled:hover:bg-transparent"
              >
                <Minus aria-hidden="true" className="h-4 w-4" />
              </button>
              <span
                aria-live="polite"
                className="flex min-w-6 items-center justify-center px-0.5 text-center text-sm font-bold tabular-nums text-charcoal"
              >
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => onIncrement?.(dish)}
                disabled={disabled || atMaxQuantity}
                aria-label={`Add one more ${dish.name}`}
                className="flex h-[42px] w-11 shrink-0 items-center justify-center rounded-r-[11px] text-forest transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-forest disabled:cursor-not-allowed disabled:text-disabled-fg disabled:hover:bg-transparent"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onAdd?.(dish)}
              disabled={disabled}
              aria-busy={isUpdating || undefined}
              aria-label={`Add ${dish.name} to cart`}
              className="inline-flex h-11 w-[7.75rem] shrink-0 items-center justify-center gap-1.5 rounded-[12px] border border-transparent bg-forest px-4 text-sm font-semibold text-canvas transition-colors hover:bg-forest-deep active:bg-forest-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest disabled:cursor-not-allowed disabled:bg-disabled-bg disabled:text-disabled-fg"
            >
              <Plus aria-hidden="true" className="h-4 w-4 shrink-0" />
              Add
            </button>
          )}
        </div>
      </div>
    </article>
    </>
  );
}

export function DishCardSkeleton({ className }: { className?: string }) {
  return (
    <>
      <div
        role="status"
        aria-busy="true"
        className="tg-m-only tg-m-dish animate-pulse motion-reduce:animate-none"
      >
        <span className="sr-only">Loading dish…</span>
        <div aria-hidden="true" className="tg-m-dish__main space-y-2 py-0.5">
          <div className="h-4 w-3/4 rounded-[6px] bg-subtle" />
          <div className="h-4 w-1/3 rounded-[6px] bg-subtle" />
          <div className="h-3 w-5/6 rounded-full bg-subtle" />
        </div>
        <div aria-hidden="true" className="tg-m-dish__side">
          <div className="tg-m-dish__tile bg-subtle" />
          <div className="h-9 w-full rounded-[10px] bg-subtle" />
        </div>
      </div>
      <div
        role="status"
        aria-busy="true"
        className={cn(
          "hidden h-full flex-col rounded-[16px] border border-border-subtle bg-surface p-4 shadow-card sm:p-5 md:flex",
          className
        )}
      >
      <span className="sr-only">Loading dish…</span>
      <div
        aria-hidden="true"
        className="animate-pulse motion-reduce:animate-none"
      >
        <div className="flex items-start gap-3">
          <div className="h-16 w-16 shrink-0 rounded-[12px] bg-subtle sm:h-[72px] sm:w-[72px]" />
          <div className="flex-1 space-y-2">
            <div className="h-5 w-3/4 rounded-[8px] bg-subtle" />
            <div className="h-6 w-20 rounded-full bg-subtle" />
          </div>
          <div className="h-7 w-12 rounded-[8px] bg-subtle" />
        </div>
        <div className="mt-4 h-20 rounded-[12px] bg-subtle" />
        <div className="mt-4 flex items-center justify-between">
          <div className="h-7 w-16 rounded-[8px] bg-subtle" />
          <div className="h-11 w-[7.75rem] rounded-[12px] bg-subtle" />
        </div>
      </div>
    </div>
    </>
  );
}

function JainBadge() {
  return (
    <span className="inline-flex h-6 items-center gap-1 rounded-[8px] bg-lime/35 px-2.5 text-xs font-semibold text-forest">
      <Sprout aria-hidden="true" className="h-3.5 w-3.5" />
      Jain-friendly
    </span>
  );
}

function AllergenChip({ allergen }: { allergen: string }) {
  const { label, icon: Icon } = getAllergenMeta(allergen);
  return (
    <span className="inline-flex h-6 items-center gap-1 rounded-full border border-border-subtle bg-surface px-2 text-xs font-medium text-charcoal">
      <Icon aria-hidden="true" className="h-3 w-3 text-secondary" />
      {label}
    </span>
  );
}
