import type { HTMLAttributes } from "react";
import { cn } from "./cn";

export type CardVariant =
  | "surface"
  | "subtle"
  | "selected"
  | "forest"
  | "elevated";

export type CardPadding = "none" | "sm" | "md" | "lg";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  padding?: CardPadding;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  surface: "bg-surface border border-border-subtle text-charcoal",
  subtle: "bg-subtle border border-border-subtle text-charcoal",
  selected: "bg-success-bg border border-forest text-charcoal",
  forest: "bg-forest border border-forest text-white",
  elevated: "bg-surface border border-border-subtle text-charcoal shadow-raised",
};

const PADDING_CLASSES: Record<CardPadding, string> = {
  none: "",
  sm: "p-4",
  md: "p-5",
  lg: "p-6",
};

export function Card({
  variant = "surface",
  padding = "md",
  className,
  ...props
}: CardProps) {
  return (
    <div
      data-surface={variant === "forest" ? "forest" : undefined}
      className={cn(
        "rounded-[16px] min-w-0",
        VARIANT_CLASSES[variant],
        PADDING_CLASSES[padding],
        className
      )}
      {...props}
    />
  );
}
