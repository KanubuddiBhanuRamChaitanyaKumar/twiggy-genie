"use client";

import { UtensilsCrossed } from "lucide-react";
import { Button, EmptyState, ErrorState, cn } from "@/components/ui";
import type { Cart, Dish, Restaurant } from "@/types/catalog";
import { DishCard, DishCardSkeleton } from "./DishCard";
import { MenuCartRail } from "./MenuCartRail";
import { MenuHeader } from "./MenuHeader";

export interface MenuViewProps {
  restaurant: Restaurant;
  dishes: Dish[];
  cart: Cart | null;
  profileDiet: string;
  profileAllergens: string[];
  isLoading: boolean;
  error: string;
  busy?: boolean;
  pendingDishId: string | null;
  pendingDishIds?: ReadonlySet<string>;
  isCartSyncing?: boolean;
  onBack: () => void;
  onRetry: () => void;
  onManagePreferences: () => void;
  onAddDish: (dish: Dish) => void;
  onUpdateQuantity: (dishId: string, nextQuantity: number) => void;
  onReviewCart: () => void;
}

export function MenuView({
  restaurant,
  dishes,
  cart,
  profileDiet,
  profileAllergens,
  isLoading,
  error,
  pendingDishId,
  pendingDishIds,
  isCartSyncing = false,
  onBack,
  onRetry,
  onManagePreferences,
  onAddDish,
  onUpdateQuantity,
  onReviewCart,
}: MenuViewProps) {
  const orderingClosed = !restaurant.is_open;
  const cartBelongsHere = cart?.restaurantId === restaurant.id;
  const cartItems = cart?.items ?? [];
  const hasCartItems = cartItems.length > 0 && (cart?.itemCount ?? 0) > 0;

  return (
    <section
      aria-labelledby="menu-section-heading"
      className={cn("space-y-6", hasCartItems && "pb-24 lg:pb-0")}
    >
      <MenuHeader
        restaurant={restaurant}
        profileDiet={profileDiet}
        profileAllergens={profileAllergens}
        onBack={onBack}
        onManagePreferences={onManagePreferences}
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_336px] lg:items-start xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-forest">
                Menu
              </p>
              <h2
                id="menu-section-heading"
                className="mt-1 font-heading text-2xl font-bold tracking-tight text-charcoal sm:text-[1.75rem]"
              >
                Explore the menu
              </h2>
              <p className="mt-1 text-sm text-secondary">
                Dietary labels, spice level, allergens, and prep time are listed
                on every dish.
              </p>
            </div>
            {!isLoading && !error ? (
              <p
                aria-live="polite"
                className="text-sm font-medium text-secondary tabular-nums"
              >
                {dishes.length} {dishes.length === 1 ? "dish" : "dishes"}
              </p>
            ) : null}
          </div>

          {error && !isLoading ? (
            <ErrorState
              title="Could not load this menu"
              description={error}
              action={
                <Button variant="primary" onClick={onRetry}>
                  Try again
                </Button>
              }
            />
          ) : isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, index) => (
                <DishCardSkeleton key={index} />
              ))}
            </div>
          ) : dishes.length === 0 ? (
            <EmptyState
              icon={<UtensilsCrossed className="h-5 w-5" />}
              title="No matching dishes found"
              description="Try adjusting your dietary preferences or allergens to view more items from this kitchen."
              action={
                <Button variant="outline" onClick={onManagePreferences}>
                  Manage food preferences
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {dishes.map((dish) => {
                const quantity = cartBelongsHere
                  ? (cart?.items.find((item) => item.dish_id === dish.id)
                      ?.quantity ?? 0)
                  : 0;

                return (
                  <DishCard
                    key={dish.id}
                    dish={dish}
                    cuisine={restaurant.cuisine}
                    quantity={quantity}
                    orderingClosed={orderingClosed}
                    disabled={false}
                    isUpdating={Boolean(
                      pendingDishIds?.has(dish.id) || pendingDishId === dish.id
                    )}
                    onAdd={onAddDish}
                    onIncrement={(selected) =>
                      onUpdateQuantity(selected.id, quantity + 1)
                    }
                    onDecrement={(selected) =>
                      onUpdateQuantity(selected.id, quantity - 1)
                    }
                  />
                );
              })}
            </div>
          )}
        </div>

        <MenuCartRail
          className="hidden lg:flex"
          items={cartItems}
          kitchenName={cart?.restaurantName}
          selectedRestaurantId={restaurant.id}
          cartRestaurantId={cart?.restaurantId}
          itemCount={cart?.itemCount}
          subtotal={cart?.subtotal}
          disabled={false}
          pendingDishId={pendingDishId}
          pendingDishIds={pendingDishIds}
          isSyncing={isCartSyncing}
          onIncrement={onUpdateQuantity}
          onDecrement={onUpdateQuantity}
          onViewCart={onReviewCart}
        />
      </div>
    </section>
  );
}
