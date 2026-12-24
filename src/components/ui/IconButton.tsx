import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "./cn";

export type IconButtonVariant = "subtle" | "outline" | "ghost" | "forest";

export interface IconButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  "aria-label": string;
  icon: ReactNode;
  variant?: IconButtonVariant;
}

const VARIANT_CLASSES: Record<IconButtonVariant, string> = {
  subtle:
    "bg-subtle text-charcoal hover:bg-[#e7e6dd] active:bg-[#dcdbd1] focus-visible:outline-forest",
  outline:
    "bg-surface text-forest border border-border-control hover:bg-success-bg hover:border-forest focus-visible:outline-forest",
  ghost:
    "bg-transparent text-charcoal hover:bg-subtle active:bg-[#e7e6dd] focus-visible:outline-forest",
  forest:
    "bg-forest text-white hover:bg-forest-hover active:bg-forest-pressed focus-visible:outline-lime",
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      icon,
      variant = "subtle",
      className,
      type = "button",
      disabled,
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled}
        className={cn(
          "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] transition-colors duration-150",
          "focus-visible:outline-2 focus-visible:outline-offset-2",
          "disabled:bg-disabled-bg disabled:text-disabled-fg disabled:border-border-subtle disabled:cursor-not-allowed",
          VARIANT_CLASSES[variant],
          className
        )}
        {...props}
      >
        <span className="inline-flex h-5 w-5 items-center justify-center" aria-hidden="true">
          {icon}
        </span>
      </button>
    );
  }
);

IconButton.displayName = "IconButton";
