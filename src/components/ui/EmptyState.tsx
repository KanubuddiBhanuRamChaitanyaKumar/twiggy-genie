import type { ReactNode } from "react";
import { ShoppingBag } from "lucide-react";
import { cn } from "./cn";

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "rounded-[16px] border border-border-subtle bg-surface p-8 text-left sm:p-10",
        className
      )}
    >
      <div
        className="inline-flex h-12 w-12 items-center justify-center rounded-[12px] bg-success-bg text-forest"
        aria-hidden="true"
      >
        {icon ?? <ShoppingBag className="h-5 w-5" />}
      </div>

      <h3 className="mt-5 font-heading text-xl font-bold leading-7 text-charcoal">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-sm leading-5 text-secondary">
        {description}
      </p>

      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
