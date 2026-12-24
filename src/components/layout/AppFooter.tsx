import { BrandLogo } from "./BrandLogo";

export interface AppFooterProps {
  city: string;
}

export function AppFooter({ city }: AppFooterProps) {
  return (
    <footer className="mt-14 border-t border-border-subtle bg-surface/60">
      <div className="page-container flex flex-col items-start justify-between gap-3 py-6 text-xs text-secondary sm:flex-row sm:items-center">
        <BrandLogo />
        <span className="sm:ml-auto">
          Delivery in {city} · Thoughtful discovery. Explicit checkout.
        </span>
      </div>
    </footer>
  );
}
