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
  onOpenMobileCart?: () => void;
  mobileCartOpen?: boolean;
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
  onOpenMobileCart,
  mobileCartOpen = false,
}: MenuViewProps) {
  const orderingClosed = !restaurant.is_open;
  const cartBelongsHere = cart?.restaurantId === restaurant.id;
  const cartItems = cart?.items ?? [];
  const hasCartItems = cartItems.length > 0 && (cart?.itemCount ?? 0) > 0;

  return (
    <section
      aria-labelledby="menu-section-heading"
      className={cn("space-y-4 md:space-y-6", hasCartItems && "pb-16 lg:pb-0")}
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
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2 md:mb-5">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-forest md:text-[11px] md:tracking-[0.16em]">
                Menu
              </p>
              <h2
                id="menu-section-heading"
                className="mt-0.5 font-heading text-[1.125rem] font-bold tracking-tight text-charcoal md:mt-1 md:text-[1.75rem]"
              >
                Explore the menu
              </h2>
              <p className="mt-0.5 text-[12.5px] text-secondary md:mt-1 md:text-sm">
                Dietary labels, spice level, allergens, and prep time are listed
                on every dish.
              </p>
            </div>
            {!isLoading && !error ? (
              <p
                aria-live="polite"
                className="text-xs font-medium text-secondary tabular-nums md:text-sm"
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
            <div className="grid gap-2.5 md:grid-cols-2 md:gap-4">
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
            <div className="grid gap-2.5 md:grid-cols-2 md:gap-4">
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
          onMobileCartOpen={onOpenMobileCart}
          mobileCartOpen={mobileCartOpen}
        />
      </div>
    </section>
  );
}
