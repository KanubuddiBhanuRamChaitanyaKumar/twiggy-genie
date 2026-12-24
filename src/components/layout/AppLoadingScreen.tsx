import { Loader2 } from "lucide-react";
import { BrandLogo } from "./BrandLogo";

export function AppLoadingScreen() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-6">
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center text-center"
      >
        <BrandLogo />
        <Loader2
          className="mt-6 h-6 w-6 animate-spin text-forest"
          aria-hidden="true"
        />
        <p className="mt-3 font-heading text-lg font-bold text-charcoal">
          Preparing your table...
        </p>
        <p className="mt-1 text-sm text-secondary">
          Twiggy Genie is getting ready
        </p>
      </div>
    </main>
  );
}
