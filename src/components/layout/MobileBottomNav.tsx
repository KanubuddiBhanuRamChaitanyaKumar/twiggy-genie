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
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="grid grid-cols-4 gap-1 px-2 py-1.5">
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
                "relative flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-[12px] px-1 text-[11px] font-semibold leading-4 transition-colors duration-150",
                "focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-forest",
                isActive
                  ? "bg-success-bg text-forest"
                  : "text-secondary hover:bg-subtle hover:text-charcoal"
              )}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon className="h-5 w-5" aria-hidden="true" />
                {isCart && cartItemCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-2.5 -top-1.5 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-lime px-1 text-[10px] font-bold leading-none text-forest ring-2 ring-surface tabular-nums"
                  >
                    {cartItemCount > 99 ? "99+" : cartItemCount}
                  </span>
                )}
              </span>
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
