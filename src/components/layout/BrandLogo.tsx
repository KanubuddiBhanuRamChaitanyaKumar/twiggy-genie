import { cn } from "@/components/ui";

export interface BrandLogoProps {
  tone?: "dark" | "light";
  compact?: boolean;
  className?: string;
}

export function BrandLogo({
  tone = "dark",
  compact = false,
  className,
}: BrandLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 shrink-0", className)}>
      <span
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-lime text-forest"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 5c0 1.2 1 1.8 1 3" />
          <path d="M14 4c0 1.2 1 1.8 1 3" />
          <path d="M4.5 12h15a7.5 7.5 0 0 1-15 0Z" />
          <path d="M9 19.5h6" />
        </svg>
      </span>
      {!compact && (
        <span
          className={cn(
            "font-heading text-lg font-bold tracking-tight leading-none whitespace-nowrap",
            tone === "light" ? "text-white" : "text-forest"
          )}
        >
          Twiggy Genie
        </span>
      )}
    </span>
  );
}
