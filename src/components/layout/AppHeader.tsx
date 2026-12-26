"use client";

import {
  Clock,
  LogOut,
  MapPin,
  Search,
  ShoppingBag,
  User,
} from "lucide-react";
import { Button, IconButton, cn } from "@/components/ui";
import { BrandLogo } from "./BrandLogo";

export type AppTab = "discover" | "cart" | "profile" | "orders";

export interface AppHeaderProps {
  activeTab: AppTab;
  onNavigate: (tab: AppTab) => void;
  cartItemCount: number;
  city: string;
  userEmail: string;
  onLogout: () => void;
  busy?: boolean;
}

const DESKTOP_NAV_ITEMS: Array<{
  tab: AppTab;
  label: string;
  icon: typeof Search;
}> = [
  { tab: "discover", label: "Explore", icon: Search },
  { tab: "orders", label: "Orders", icon: Clock },
  { tab: "cart", label: "Cart", icon: ShoppingBag },
  { tab: "profile", label: "Account", icon: User },
];

export function AppHeader({
  activeTab,
  onNavigate,
  cartItemCount,
  city,
  userEmail,
  onLogout,
  busy = false,
}: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle bg-surface pt-[env(safe-area-inset-top)] md:bg-surface/95 md:backdrop-blur">
      <div className="page-container flex h-[52px] items-center justify-between gap-2 md:h-[72px] md:gap-4">
        <button
          type="button"
          onClick={() => onNavigate("discover")}
          aria-label="Twiggy Genie — Go to Explore"
          className="inline-flex min-h-11 items-center rounded-[12px] pr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
        >
          <BrandLogo />
        </button>

        {/* Mobile compact location + sign out */}
        <div className="flex items-center gap-1.5 md:hidden min-w-0">
          <button
            type="button"
            onClick={() => onNavigate("discover")}
            className="inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-[12px] px-2.5 text-sm font-semibold text-forest hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
            aria-label={`Selected city: ${city}. Go to Explore.`}
          >
            <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate max-w-[100px]">{city}</span>
          </button>

          <IconButton
            aria-label="Sign out"
            variant="ghost"
            onClick={onLogout}
            disabled={busy}
            icon={<LogOut className="h-4 w-4" />}
          />
        </div>

        {/* Desktop & tablet navigation & account controls */}
        <div className="hidden md:flex items-center gap-1.5 lg:gap-4 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate("discover")}
            className="inline-flex min-h-11 max-w-[124px] shrink-0 items-center gap-1.5 rounded-[12px] px-2 text-sm font-semibold text-forest hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest lg:max-w-none lg:px-3"
            aria-label={`Selected city: ${city}. Go to Explore.`}
          >
            <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{city}</span>
          </button>

          <nav aria-label="Main navigation" className="flex items-center gap-0.5 lg:gap-1">
            {DESKTOP_NAV_ITEMS.map(({ tab, label, icon: Icon }) => {
              const isActive = activeTab === tab;
              const isCart = tab === "cart";
              const displayLabel =
                isCart && cartItemCount > 0 ? `${label} (${cartItemCount})` : label;

              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => onNavigate(tab)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-1.5 rounded-[12px] px-2.5 text-sm font-semibold whitespace-nowrap transition-colors duration-150 lg:gap-2 lg:px-3.5",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest",
                    isActive
                      ? "bg-success-bg text-forest"
                      : "text-charcoal hover:bg-subtle"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{displayLabel}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 pl-2 border-l border-border-subtle">
            <span
              className="hidden xl:block max-w-[160px] truncate text-xs font-medium text-secondary"
              title={userEmail}
            >
              {userEmail}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={onLogout}
              disabled={busy}
              leadingIcon={<LogOut className="h-4 w-4" />}
            >
              Sign out
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
