import type { ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "./cn";

export interface ErrorStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function ErrorState({
  icon,
  title,
  description,
  action,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "rounded-[16px] border border-danger-border bg-surface p-8 text-left sm:p-10",
        className
      )}
    >
      <div
        className="inline-flex h-12 w-12 items-center justify-center rounded-[12px] bg-danger-bg text-danger-fg"
        aria-hidden="true"
      >
        {icon ?? <AlertCircle className="h-5 w-5" />}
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
