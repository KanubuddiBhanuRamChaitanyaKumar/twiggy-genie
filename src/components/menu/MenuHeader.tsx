"use client";

import { useState } from "react";
import Image from "next/image";
import {
  ArrowLeft,
  Clock,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Store,
} from "lucide-react";
import { Badge, Button, cn } from "@/components/ui";
import { getAllergenMeta, getCuisineTheme } from "@/lib/catalog-meta";
import { formatPriceBand, formatRating } from "@/lib/format";
import {
  getRestaurantImage,
  getRestaurantImageAlt,
} from "@/lib/restaurant-images";
import type { Restaurant } from "@/types/catalog";

export interface MenuHeaderProps {
  restaurant: Restaurant;
  profileDiet: string;
  profileAllergens: string[];
  onBack: () => void;
  onManagePreferences: () => void;
}

const DIET_SUMMARY_LABEL: Record<string, string> = {
  veg: "Vegetarian filter active",
  eggetarian: "Eggetarian filter active",
  nonveg: "Non-veg filter active",
  jain: "Jain filter active",
};

export function MenuHeader({
  restaurant,
  profileDiet,
  profileAllergens,
  onBack,
  onManagePreferences,
}: MenuHeaderProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const theme = getCuisineTheme(restaurant.cuisine);
  const ThemeIcon = theme.icon;
  const isOpen = restaurant.is_open;
  const rating = formatRating(restaurant.rating);
  const priceBand = formatPriceBand(restaurant.price_band);
  const openHours = restaurant.open_hours?.trim();
  const restaurantImage = getRestaurantImage(restaurant);
  const hasPhoto = Boolean(restaurantImage) && failedSrc !== restaurantImage;
  const hasSafetyFilters =
    profileDiet !== "any" || profileAllergens.length > 0;

  return (
    <div className="space-y-3 md:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 md:gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={onBack}
          leadingIcon={<ArrowLeft className="h-4 w-4" />}
        >
          Back to restaurants
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={onManagePreferences}
          leadingIcon={<SlidersHorizontal className="h-4 w-4" />}
        >
          Manage food preferences
        </Button>
      </div>

      <section className="overflow-hidden rounded-[18px] border border-border-subtle bg-surface shadow-card md:rounded-[24px]">
        <div className="grid sm:grid-cols-[220px_minmax(0,1fr)] lg:grid-cols-[280px_minmax(0,1fr)]">
          <div
            className="relative flex h-36 items-center justify-center overflow-hidden sm:h-full sm:min-h-[200px]"
            style={{ backgroundColor: theme.background }}
          >
            {hasPhoto && restaurantImage ? (
              <>
                <Image
                  key={restaurantImage}
                  src={restaurantImage}
                  alt={getRestaurantImageAlt(restaurant)}
                  fill
                  priority
                  sizes="(max-width: 639px) 100vw, (max-width: 1023px) 220px, 280px"
                  onError={() => setFailedSrc(restaurantImage)}
                  className={cn(
                    "object-cover object-center",
                    !isOpen && "opacity-75 grayscale-[0.45]"
                  )}
                />
                <div
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute inset-0",
                    isOpen
                      ? "bg-gradient-to-t from-charcoal/35 via-transparent to-charcoal/10"
                      : "bg-charcoal/25"
                  )}
                />
                <div
                  aria-hidden="true"
                  className="absolute bottom-3 left-3 flex h-11 w-11 items-center justify-center rounded-[12px] border border-border-subtle bg-surface/95 shadow-card backdrop-blur-[2px]"
                >
                  <ThemeIcon
                    className="h-5 w-5"
                    strokeWidth={1.9}
                    style={{ color: isOpen ? theme.ink : "#6C746D" }}
                  />
                </div>
              </>
            ) : (
              <>
                <ThemeIcon
                  aria-hidden="true"
                  strokeWidth={1.1}
                  className={cn(
                    "absolute -right-6 -top-6 h-40 w-40 -rotate-12",
                    isOpen ? "opacity-20" : "opacity-10"
                  )}
                  style={{ color: isOpen ? theme.ink : "#6C746D" }}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.55)_1px,transparent_1px)] bg-[length:14px_14px] opacity-70"
                />
                <div
                  aria-hidden="true"
                  className="relative flex h-16 w-16 items-center justify-center rounded-[16px] border border-border-subtle bg-surface shadow-card"
                >
                  <ThemeIcon
                    className="h-7 w-7"
                    strokeWidth={1.8}
                    style={{ color: isOpen ? theme.ink : "#6C746D" }}
                  />
                </div>
              </>
            )}
          </div>

          <div className="min-w-0 p-3.5 md:p-6 lg:p-7">
            <div className="flex flex-wrap items-start justify-between gap-2 md:gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-secondary md:text-[11px] md:tracking-[0.16em]">
                  {restaurant.cuisine}
                </p>
                <h1 className="mt-1 text-balance font-heading text-xl font-bold leading-tight tracking-tight text-charcoal md:mt-1.5 md:text-3xl lg:text-4xl">
                  {restaurant.name}
                </h1>
              </div>

              <span
                className={cn(
                  "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[999px] px-3 text-xs font-semibold",
                  isOpen
                    ? "bg-success-bg text-forest"
                    : "bg-charcoal text-canvas"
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
              </span>
            </div>

            {restaurant.description ? (
              /* Render restaurant description strictly as inert plain text */
              <p className="mt-2.5 max-w-2xl text-pretty text-sm leading-relaxed text-secondary">
                {restaurant.description}
              </p>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-charcoal">
              <span
                aria-label={`Rated ${rating} out of 5`}
                className="inline-flex h-7 items-center gap-1 rounded-[8px] bg-subtle px-2 text-sm font-semibold"
              >
                <Star
                  aria-hidden="true"
                  className="h-3.5 w-3.5 fill-rating text-rating"
                />
                <span aria-hidden="true">{rating}</span>
              </span>

              <span className="inline-flex items-center gap-1.5">
                <MapPin
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-secondary"
                />
                {restaurant.city}
              </span>

              <span
                className="inline-flex h-6 items-center rounded-[8px] border border-border-subtle px-2 text-xs font-semibold tracking-[0.08em]"
                aria-label={`Price band: ${priceBand}`}
              >
                {priceBand}
              </span>

              {openHours ? (
                <span className="inline-flex items-center gap-1.5 text-secondary">
                  <Clock aria-hidden="true" className="h-4 w-4 shrink-0" />
                  {openHours}
                </span>
              ) : null}
            </div>

            {hasSafetyFilters ? (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border-subtle pt-4">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-forest">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Active filters
                </span>
                {DIET_SUMMARY_LABEL[profileDiet] ? (
                  <Badge tone="success">
                    {DIET_SUMMARY_LABEL[profileDiet]}
                  </Badge>
                ) : null}
                {profileAllergens.map((allergen) => (
                  <Badge key={allergen} tone="neutral">
                    No {getAllergenMeta(allergen).label.toLowerCase()}
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {!isOpen ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-[16px] border border-warning-border bg-warning-bg px-4 py-3.5 text-sm text-warning-fg"
        >
          <Store
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <p>
            <strong className="font-semibold">Kitchen closed.</strong> You can
            browse the menu now, and ordering will resume when the restaurant
            reopens.
          </p>
        </div>
      ) : null}
    </div>
  );
}
