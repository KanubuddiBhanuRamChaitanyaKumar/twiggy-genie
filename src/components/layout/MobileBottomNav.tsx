"use client";

import { Clock, Home, ShoppingBag, User } from "lucide-react";
import { cn } from "@/components/ui";
import type { AppTab } from "./AppHeader";

export interface MobileBottomNavProps {
  activeTab: AppTab;
  onNavigate: (tab: AppTab) => void;
  cartItemCount: number;
}

const MOBILE_NAV_ITEMS: Array<{
  tab: AppTab;
  label: string;
  icon: typeof Home;
}> = [
  { tab: "discover", label: "Explore", icon: Home },
  { tab: "orders", label: "Orders", icon: Clock },
  { tab: "cart", label: "Cart", icon: ShoppingBag },
  { tab: "profile", label: "Account", icon: User },
];

export function MobileBottomNav({
  activeTab,
  onNavigate,
  cartItemCount,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="tg-m-bottomnav md:hidden"
    >
      {MOBILE_NAV_ITEMS.map(({ tab, label, icon: Icon }) => {
        const isActive = activeTab === tab;
        const isCart = tab === "cart";

        return (
          <button
            key={tab}
            type="button"
            onClick={() => onNavigate(tab)}
            aria-current={isActive ? "page" : undefined}
            aria-label={
              isCart && cartItemCount > 0
                ? `${label}, ${cartItemCount} ${cartItemCount === 1 ? "item" : "items"}`
                : label
            }
            className={cn(
              "tg-m-navbtn transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-forest",
              isActive && "tg-m-navbtn--active"
            )}
          >
            <span className="tg-m-navicon">
              <Icon aria-hidden="true" />
              {isCart && cartItemCount > 0 && (
                <span aria-hidden="true" className="tg-m-navbadge tabular-nums">
                  {cartItemCount > 99 ? "99+" : cartItemCount}
                </span>
              )}
            </span>
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
