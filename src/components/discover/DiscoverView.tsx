"use client";

import { RotateCcw, Search } from "lucide-react";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  FilterPill,
  Input,
  Select,
} from "@/components/ui";
import { SUPPORTED_CUISINES } from "@/lib/catalog-meta";
import { DIET_OPTIONS, SUPPORTED_CITIES } from "@/lib/constants";
import type { DiscoverFilters, Restaurant } from "@/types/catalog";
import { DiscoverHero } from "./DiscoverHero";
import { RestaurantCard, RestaurantCardSkeleton } from "./RestaurantCard";
import { TwiggyBackdrop } from "./TwiggyBackdrop";

export interface DiscoverViewProps {
  restaurants: Restaurant[];
  filteredCount: number;
  city: string;
  cuisine: string;
  diet: string;
  openNow: boolean;
  search: string;
  isLoading: boolean;
  error: string;
  onCityChange: (value: string) => void;
  onCuisineChange: (value: string) => void;
  onDietChange: (value: string) => void;
  onOpenNowChange: (value: boolean) => void;
  onSearchChange: (value: string) => void;
  onFindRestaurants: (override?: Partial<DiscoverFilters>) => void;
  onResetFilters: () => void;
  onRetry: () => void;
  onExploreRestaurant: (restaurant: Restaurant) => void;
  onManagePreferences: () => void;
}

const CITY_SELECT_OPTIONS = SUPPORTED_CITIES.map((city) => ({
  value: city,
  label: city,
}));

const CUISINE_SELECT_OPTIONS = [
  { value: "", label: "All cuisines" },
  ...SUPPORTED_CUISINES.map((cuisine) => ({
    value: cuisine,
    label: cuisine,
  })),
];

export function DiscoverView({
  restaurants,
  filteredCount,
  city,
  cuisine,
  diet,
  openNow,
  search,
  isLoading,
  error,
  onCityChange,
  onCuisineChange,
  onDietChange,
  onOpenNowChange,
  onSearchChange,
  onFindRestaurants,
  onResetFilters,
  onRetry,
  onExploreRestaurant,
  onManagePreferences,
}: DiscoverViewProps) {
  const hasActiveFilters =
    Boolean(cuisine) ||
    diet !== "any" ||
    openNow ||
    Boolean(search.trim());

  const countLabel = isLoading
    ? "Updating kitchens..."
    : `${filteredCount} ${filteredCount === 1 ? "place" : "places"} found`;

  return (
    <div className="relative isolate space-y-8">
      {/* Original responsive illustrated backdrop — strictly scoped to Homepage/Discover */}
      <TwiggyBackdrop />

      <DiscoverHero
        eyebrow="Your next favourite meal awaits"
        title={
          <>
            Cravings meet{" "}
            <span className="block text-lime">good choices.</span>
          </>
        }
        description="Explore kitchens in your city with dietary preferences, allergen awareness, and transparent checkout built into every step."
        primaryAction={{ label: "Explore kitchens", href: "#restaurants" }}
        secondaryAction={{
          label: "Manage food preferences",
          onClick: onManagePreferences,
        }}
        categories={SUPPORTED_CUISINES}
      />

      <section id="restaurants" aria-labelledby="restaurants-heading" className="scroll-mt-24">
        <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-forest">
              Explore
            </p>
            <h2
              id="restaurants-heading"
              className="mt-1 font-heading text-2xl font-bold tracking-tight text-charcoal sm:text-[1.75rem]"
            >
              Restaurants in {city}
            </h2>
            <p className="mt-1 text-sm text-secondary">
              Choose a kitchen to explore its menu.
            </p>
          </div>
          <p
            aria-live="polite"
            className="text-sm font-medium text-secondary tabular-nums"
          >
            {countLabel}
          </p>
        </div>

        <Card padding="md" className="mb-6 rounded-[24px] shadow-card sm:p-5">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              onFindRestaurants();
            }}
            className="space-y-4"
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
              <Select
                label="City"
                value={city}
                options={CITY_SELECT_OPTIONS}
                onChange={(e) => {
                  const nextCity = e.target.value;
                  onCityChange(nextCity);
                  onFindRestaurants({ city: nextCity });
                }}
              />

              <Select
                label="Cuisine"
                value={cuisine}
                options={CUISINE_SELECT_OPTIONS}
                onChange={(e) => {
                  const nextCuisine = e.target.value;
                  onCuisineChange(nextCuisine);
                  onFindRestaurants({ cuisine: nextCuisine });
                }}
              />

              <Select
                label="Diet"
                value={diet}
                options={DIET_OPTIONS}
                onChange={(e) => {
                  const nextDiet = e.target.value;
                  onDietChange(nextDiet);
                  onFindRestaurants({ diet: nextDiet });
                }}
              />

              <div className="flex items-end">
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={isLoading}
                  className="w-full lg:w-auto"
                >
                  {isLoading ? "Searching..." : "Find restaurants"}
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Input
                type="search"
                label="Search restaurants"
                hideLabel
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search by restaurant name, cuisine, or description..."
                containerClassName="flex-1"
              />

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <FilterPill
                  label="Open now"
                  active={openNow}
                  onClick={() => {
                    const nextOpenNow = !openNow;
                    onOpenNowChange(nextOpenNow);
                    onFindRestaurants({ openNow: nextOpenNow });
                  }}
                />

                {hasActiveFilters && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onResetFilters}
                    disabled={isLoading}
                    leadingIcon={<RotateCcw className="h-4 w-4" />}
                  >
                    Reset filters
                  </Button>
                )}
              </div>
            </div>
          </form>
        </Card>

        {error && !isLoading ? (
          <ErrorState
            title="Could not load restaurants"
            description={error}
            action={
              <Button variant="primary" onClick={onRetry}>
                Try again
              </Button>
            }
          />
        ) : isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <RestaurantCardSkeleton key={index} />
            ))}
          </div>
        ) : restaurants.length === 0 ? (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="No restaurants found"
            description={
              hasActiveFilters
                ? "Try clearing one or more filters or switching to another city."
                : `No kitchens are currently listed in ${city}.`
            }
            action={
              hasActiveFilters ? (
                <Button variant="primary" onClick={onResetFilters}>
                  Reset filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {restaurants.map((restaurant) => (
              <RestaurantCard
                key={restaurant.id}
                restaurant={restaurant}
                onExplore={onExploreRestaurant}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
