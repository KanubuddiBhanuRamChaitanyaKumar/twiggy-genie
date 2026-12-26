"use client";

import { useState } from "react";
import Image from "next/image";
import { ArrowRight, Clock, MapPin, Star } from "lucide-react";
import { cn } from "@/components/ui";
import { getCuisineTheme } from "@/lib/catalog-meta";
import {
  getRestaurantImage,
  getRestaurantImageAlt,
} from "@/lib/restaurant-images";
import { formatPriceBand, formatRating } from "@/lib/format";
import type { Restaurant } from "@/types/catalog";

export interface RestaurantCardProps {
  restaurant?: Restaurant;
  isLoading?: boolean;
  onExplore?: (restaurant: Restaurant) => void;
  className?: string;
}

export function RestaurantCard({
  restaurant,
  isLoading = false,
  onExplore,
  className,
}: RestaurantCardProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (isLoading || !restaurant) {
    return <RestaurantCardSkeleton className={className} />;
  }

  const theme = getCuisineTheme(restaurant.cuisine);
  const ThemeIcon = theme.icon;
  const isOpen = restaurant.is_open;
  const rating = formatRating(restaurant.rating);
  const priceBand = formatPriceBand(restaurant.price_band);
  const openHours = restaurant.open_hours?.trim();
  const restaurantImage = getRestaurantImage(restaurant);
  const hasPhoto = Boolean(restaurantImage) && failedSrc !== restaurantImage;

  return (
    <>
      {/* Phone-only compact v0 kitchen row (< 768px) */}
      <article
        aria-labelledby={`restaurant-${restaurant.id}-mobile-name`}
        className="tg-m-only tg-m-rest"
      >
        <div
          className="tg-m-rest__img"
          style={{ backgroundColor: theme.background }}
        >
          {hasPhoto && restaurantImage ? (
            <Image
              src={restaurantImage}
              alt={getRestaurantImageAlt(restaurant)}
              fill
              sizes="88px"
              onError={() => setFailedSrc(restaurantImage)}
              className={cn(
                "object-cover object-center",
                !isOpen && "opacity-75 grayscale-[0.45]"
              )}
            />
          ) : (
            <ThemeIcon
              aria-hidden="true"
              strokeWidth={1.2}
              className={cn(
                "absolute -right-2 -top-2 h-16 w-16 -rotate-12",
                isOpen ? "opacity-25" : "opacity-15"
              )}
              style={{ color: isOpen ? theme.ink : "#6C746D" }}
            />
          )}
          <p className={cn("tg-m-rest__pill", isOpen ? "is-open" : "is-closed")}>
            <span aria-hidden="true" className="tg-m-rest__pill-dot" />
            {isOpen ? "Open now" : "Closed"}
          </p>
        </div>

        <div className="tg-m-rest__body">
          <div className="tg-m-rest__head">
            <h3
              id={`restaurant-${restaurant.id}-mobile-name`}
              className="tg-m-rest__name"
            >
              {restaurant.name}
            </h3>
            <span
              className="tg-m-rest__rating"
              aria-label={`Rated ${rating} out of 5`}
            >
              <Star
                aria-hidden="true"
                className="h-[11px] w-[11px] fill-rating text-rating"
              />
              <span aria-hidden="true">{rating}</span>
            </span>
          </div>
          <p className="tg-m-rest__cuisine">
            {restaurant.cuisine}
            <span aria-label={`Price band: ${priceBand}`}>{priceBand}</span>
          </p>
          <p className="tg-m-rest__desc">{restaurant.description}</p>
          <div className="tg-m-rest__meta">
            <span>
              <MapPin aria-hidden="true" />
              {restaurant.city}
            </span>
            {openHours ? (
              <span>
                <Clock aria-hidden="true" />
                {openHours}
              </span>
            ) : null}
          </div>
        </div>

        <div className="tg-m-rest__foot">
          <p className="tg-m-rest__status">
            {isOpen ? "Accepting orders" : "Browse menu only"}
          </p>
          <button
            type="button"
            onClick={() => onExplore?.(restaurant)}
            aria-label={`Explore menu for ${restaurant.name}`}
            className={cn(
              "tg-m-rest__cta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest",
              !isOpen && "is-closed"
            )}
          >
            Explore menu
            <ArrowRight aria-hidden="true" className="h-[13px] w-[13px]" />
          </button>
        </div>
      </article>

      {/* Tablet & desktop full card (>= 768px) — preserved verbatim */}
      <article
        className={cn(
          "group hidden h-full min-w-0 flex-col overflow-hidden rounded-[24px] border border-border-subtle bg-surface shadow-card transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-lift motion-reduce:transition-none motion-reduce:hover:translate-y-0 md:flex",
          !isOpen && "hover:translate-y-0 hover:shadow-card",
          className
        )}
      >
      <div className="relative">
        <div
          className="relative h-44 overflow-hidden"
          style={{ backgroundColor: theme.background }}
        >
          {hasPhoto && restaurantImage ? (
            <>
              <Image
                src={restaurantImage}
                alt={getRestaurantImageAlt(restaurant)}
                fill
                sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw"
                onError={() => setFailedSrc(restaurantImage)}
                className={cn(
                  "object-cover object-center transition-transform duration-300 motion-reduce:transition-none",
                  isOpen
                    ? "group-hover:scale-[1.03]"
                    : "opacity-75 grayscale-[0.45]"
                )}
              />
              <div
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute inset-0",
                  isOpen
                    ? "bg-gradient-to-t from-charcoal/25 via-transparent to-charcoal/15"
                    : "bg-charcoal/25"
                )}
              />
            </>
          ) : (
            <>
              <ThemeIcon
                aria-hidden="true"
                strokeWidth={1.1}
                className={cn(
                  "absolute -right-4 -top-5 h-36 w-36 -rotate-12",
                  isOpen ? "opacity-20" : "opacity-10"
                )}
                style={{ color: isOpen ? theme.ink : "#6C746D" }}
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.55)_1px,transparent_1px)] bg-[length:14px_14px] opacity-70"
              />
            </>
          )}

          <p
            className={cn(
              "absolute right-3.5 top-3.5 inline-flex h-7 items-center gap-1.5 rounded-[999px] px-2.5 text-xs font-semibold shadow-sm backdrop-blur-[2px]",
              isOpen ? "bg-surface/95 text-forest" : "bg-charcoal/90 text-canvas"
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                isOpen ? "bg-veg" : "bg-mist"
              )}
            />
            {isOpen ? "Open now" : "Closed"}
          </p>
        </div>

        <div
          aria-hidden="true"
          className="absolute bottom-0 left-5 flex h-12 w-12 translate-y-1/2 items-center justify-center rounded-[14px] border border-border-subtle bg-surface shadow-card"
        >
          <ThemeIcon
            className="h-5 w-5"
            strokeWidth={1.9}
            style={{ color: isOpen ? theme.ink : "#6C746D" }}
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col px-5 pb-5 pt-8">
        <div className="flex items-start justify-between gap-3">
          <p className="pt-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-secondary">
            {restaurant.cuisine}
          </p>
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

        <h3 className="mt-1.5 text-balance font-heading text-xl font-bold leading-snug tracking-tight text-charcoal">
          {restaurant.name}
        </h3>

        {/* Render restaurant descriptions strictly as inert plain text */}
        <p className="mt-2 line-clamp-2 min-h-[2.75rem] text-pretty text-sm leading-relaxed text-secondary">
          {restaurant.description}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-charcoal">
          <span className="inline-flex items-center gap-1.5">
            <MapPin
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-secondary"
            />
            {restaurant.city}
          </span>
          <span
            className="inline-flex h-6 items-center rounded-[8px] border border-border-subtle px-2 text-xs font-semibold tracking-[0.08em] text-charcoal"
            aria-label={`Price band: ${priceBand}`}
          >
            {priceBand}
          </span>
        </div>

        {openHours ? (
          <p className="mt-2.5 flex items-start gap-1.5 text-sm leading-relaxed text-secondary">
            <Clock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{openHours}</span>
          </p>
        ) : null}

        <div className="mt-auto pt-5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border-subtle pt-4">
            <p className="min-w-0 text-xs font-medium leading-relaxed text-secondary">
              {isOpen ? "Accepting orders" : "Browse menu only"}
            </p>
            <button
              type="button"
              onClick={() => onExplore?.(restaurant)}
              aria-label={`Explore menu for ${restaurant.name}`}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[12px] px-4 text-sm font-semibold transition-colors",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest",
                isOpen
                  ? "bg-forest text-canvas hover:bg-forest-deep active:bg-forest-pressed"
                  : "border border-forest/30 bg-surface text-forest hover:bg-subtle"
              )}
            >
              Explore menu
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </article>
    </>
  );
}

export interface RestaurantCardSkeletonProps {
  className?: string;
}

export function RestaurantCardSkeleton({
  className,
}: RestaurantCardSkeletonProps) {
  return (
    <>
      <div
        role="status"
        aria-busy="true"
        className="tg-m-only tg-m-rest animate-pulse motion-reduce:animate-none"
      >
        <span className="sr-only">Loading restaurant…</span>
        <div aria-hidden="true" className="tg-m-rest__img bg-subtle" />
        <div aria-hidden="true" className="tg-m-rest__body space-y-2 py-0.5">
          <div className="h-3.5 w-3/4 rounded-full bg-subtle" />
          <div className="h-3 w-1/2 rounded-full bg-subtle" />
          <div className="h-3 w-full rounded-full bg-subtle" />
          <div className="h-3 w-2/3 rounded-full bg-subtle" />
        </div>
        <div aria-hidden="true" className="tg-m-rest__foot">
          <div className="h-3 w-20 rounded-full bg-subtle" />
          <div className="h-[34px] w-24 rounded-[10px] bg-subtle" />
        </div>
      </div>
      <div
        role="status"
        aria-busy="true"
        className={cn(
          "hidden h-full flex-col overflow-hidden rounded-[24px] border border-border-subtle bg-surface shadow-card md:flex",
          className
        )}
      >
      <span className="sr-only">Loading restaurant…</span>
      <div
        aria-hidden="true"
        className="animate-pulse motion-reduce:animate-none"
      >
        <div className="relative">
          <div className="h-44 bg-subtle" />
          <div className="absolute bottom-0 left-5 h-12 w-12 translate-y-1/2 rounded-[14px] border border-border-subtle bg-subtle" />
        </div>
        <div className="px-5 pb-5 pt-8">
          <div className="h-3 w-24 rounded-full bg-subtle" />
          <div className="mt-3 h-6 w-2/3 rounded-[12px] bg-subtle" />
          <div className="mt-3.5 h-4 w-full rounded-full bg-subtle" />
          <div className="mt-2 h-4 w-5/6 rounded-full bg-subtle" />
          <div className="mt-5 flex items-center gap-3">
            <div className="h-4 w-28 rounded-full bg-subtle" />
            <div className="h-5 w-12 rounded-[8px] bg-subtle" />
          </div>
          <div className="mt-3 h-4 w-36 rounded-full bg-subtle" />
          <div className="mt-5 flex items-center justify-between border-t border-border-subtle pt-4">
            <div className="h-4 w-24 rounded-full bg-subtle" />
            <div className="h-11 w-32 rounded-[12px] bg-subtle" />
          </div>
        </div>
      </div>
      </div>
    </>
  );
}
