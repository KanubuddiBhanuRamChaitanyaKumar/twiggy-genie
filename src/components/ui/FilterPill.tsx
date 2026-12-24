import type { ButtonHTMLAttributes } from "react";
import { Check } from "lucide-react";
import { cn } from "./cn";

export interface FilterPillProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  label: string;
}

export function FilterPill({
  active = false,
  label,
  className,
  type = "button",
  disabled,
  ...props
}: FilterPillProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      aria-pressed={active}
      className={cn(
        "inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[999px] px-4 text-sm font-semibold leading-5 whitespace-nowrap transition-colors duration-150",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest",
        active
          ? "bg-lime text-forest border border-lime hover:bg-lime-hover active:bg-lime-pressed"
          : "bg-surface text-charcoal border border-border-control hover:bg-subtle hover:border-forest",
        "disabled:bg-disabled-bg disabled:border-border-subtle disabled:text-disabled-fg disabled:cursor-not-allowed",
        className
      )}
      {...props}
    >
      {active && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
      <span>{label}</span>
    </button>
  );
}
