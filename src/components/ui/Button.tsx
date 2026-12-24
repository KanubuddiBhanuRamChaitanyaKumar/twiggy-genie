import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "secondary" | "outline" | "destructive";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  isLoading?: boolean;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-forest text-white hover:bg-forest-hover active:bg-forest-pressed focus-visible:outline-forest",
  secondary:
    "bg-lime text-forest hover:bg-lime-hover active:bg-lime-pressed focus-visible:outline-forest",
  outline:
    "bg-surface text-forest border border-border-control hover:bg-success-bg hover:border-forest active:bg-[#d6e9dc] focus-visible:outline-forest",
  destructive:
    "bg-danger text-white hover:bg-danger-hover active:bg-danger-pressed focus-visible:outline-danger",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-11 px-4 text-sm rounded-[12px]",
  md: "min-h-12 px-5 text-sm rounded-[12px]",
  lg: "min-h-14 px-6 text-base rounded-[12px]",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      fullWidth = false,
      isLoading = false,
      leadingIcon,
      trailingIcon,
      disabled,
      className,
      children,
      type = "button",
      ...props
    },
    ref
  ) => {
    const isDisabled = Boolean(disabled || isLoading);

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={isLoading || undefined}
        className={cn(
          "inline-flex items-center justify-center gap-2 font-semibold leading-5 transition-colors duration-150 select-none whitespace-nowrap",
          "focus-visible:outline-2 focus-visible:outline-offset-2",
          "disabled:bg-disabled-bg disabled:text-disabled-fg disabled:border-border-subtle disabled:cursor-not-allowed",
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          fullWidth && "w-full",
          className
        )}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          leadingIcon && (
            <span className="inline-flex shrink-0" aria-hidden="true">
              {leadingIcon}
            </span>
          )
        )}
        <span>{children}</span>
        {!isLoading && trailingIcon && (
          <span className="inline-flex shrink-0" aria-hidden="true">
            {trailingIcon}
          </span>
        )}
      </button>
    );
  }
);

Button.displayName = "Button";
