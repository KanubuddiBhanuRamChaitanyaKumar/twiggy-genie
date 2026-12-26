"use client";

import type { ReactNode } from "react";
import { AppFooter } from "./AppFooter";
import { AppHeader, type AppTab } from "./AppHeader";
import { MobileBottomNav } from "./MobileBottomNav";

export interface AppShellProps {
  activeTab: AppTab;
  onNavigate: (tab: AppTab) => void;
  cartItemCount: number;
  city: string;
  userEmail: string;
  onLogout: () => void;
  busy?: boolean;
  children: ReactNode;
}

export function AppShell({
  activeTab,
  onNavigate,
  cartItemCount,
  city,
  userEmail,
  onLogout,
  busy = false,
  children,
}: AppShellProps) {
  return (
    <div className="app-shell flex min-h-screen flex-col overflow-x-clip bg-canvas">
      <AppHeader
        activeTab={activeTab}
        onNavigate={onNavigate}
        cartItemCount={cartItemCount}
        city={city}
        userEmail={userEmail}
        onLogout={onLogout}
        busy={busy}
      />

      <main className="page-container flex-1 pt-3 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pt-8 md:pb-12">
        {children}
      </main>

      <div className="pb-20 md:pb-0">
        <AppFooter city={city} />
      </div>

      <MobileBottomNav
        activeTab={activeTab}
        onNavigate={onNavigate}
        cartItemCount={cartItemCount}
      />
    </div>
  );
}
