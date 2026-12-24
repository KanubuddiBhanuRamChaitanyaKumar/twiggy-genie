import { cn } from "./cn";

export type VegType = "veg" | "egg" | "nonveg";

export interface VegIndicatorProps {
  type: VegType | string;
  showLabel?: boolean;
  className?: string;
}

const VEG_CONFIG: Record<
  VegType,
  {
    label: string;
    pillClass: string;
    boxClass: string;
    symbol: "dot" | "egg" | "triangle";
    symbolColor: string;
  }
> = {
  veg: {
    label: "Veg",
    pillClass: "bg-success-bg text-success-fg",
    boxClass: "border-[#166534]",
    symbol: "dot",
    symbolColor: "bg-[#166534]",
  },
  egg: {
    label: "Egg",
    pillClass: "bg-warning-bg text-warning-fg",
    boxClass: "border-[#9a5b13]",
    symbol: "egg",
    symbolColor: "text-[#9a5b13]",
  },
  nonveg: {
    label: "Non-veg",
    pillClass: "bg-danger-bg text-danger-fg",
    boxClass: "border-danger",
    symbol: "triangle",
    symbolColor: "text-danger",
  },
};

export function VegIndicator({
  type,
  showLabel = true,
  className,
}: VegIndicatorProps) {
  const normalized: VegType =
    type === "veg" ? "veg" : type === "egg" ? "egg" : "nonveg";
  const config = VEG_CONFIG[normalized];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[999px] text-xs font-semibold leading-4 whitespace-nowrap",
        showLabel ? "px-2.5 py-1" : "p-0.5",
        showLabel && config.pillClass,
        className
      )}
      aria-label={showLabel ? undefined : config.label}
    >
      <span
        className={cn(
          "inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border-[1.5px]",
          config.boxClass
        )}
        aria-hidden="true"
      >
        {config.symbol === "dot" ? (
          <span className={cn("h-1.5 w-1.5 rounded-full", config.symbolColor)} />
        ) : config.symbol === "egg" ? (
          <svg
            viewBox="0 0 12 12"
            className={cn("h-2.5 w-2.5 fill-current", config.symbolColor)}
            aria-hidden="true"
          >
            <path d="M6 1.7C3.9 1.7 2.5 4.6 2.5 6.9a3.5 3.5 0 0 0 7 0C9.5 4.6 8.1 1.7 6 1.7Z" />
          </svg>
        ) : (
          <svg
            viewBox="0 0 8 8"
            className={cn("h-2 w-2 fill-current", config.symbolColor)}
            aria-hidden="true"
          >
            <polygon points="4,1 7.5,7 0.5,7" />
          </svg>
        )}
      </span>
      {showLabel && <span>{config.label}</span>}
    </span>
  );
}
