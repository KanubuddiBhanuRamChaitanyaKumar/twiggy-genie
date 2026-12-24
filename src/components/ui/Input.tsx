import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { AlertCircle, Search } from "lucide-react";
import { cn } from "./cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hideLabel?: boolean;
  helperText?: string;
  error?: string;
  leadingIcon?: ReactNode;
  trailingSlot?: ReactNode;
  containerClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      hideLabel = false,
      helperText,
      error,
      leadingIcon,
      trailingSlot,
      id,
      type = "text",
      className,
      containerClassName,
      disabled,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const messageId = `${inputId}-message`;
    const hasError = Boolean(error);
    const resolvedLeadingIcon =
      leadingIcon ??
      (type === "search" ? (
        <Search className="h-4 w-4 text-secondary" />
      ) : null);

    return (
      <div className={cn("w-full min-w-0", containerClassName)}>
        {label && (
          <label
            htmlFor={inputId}
            className={cn(
              "mb-2 block text-sm font-semibold leading-5 text-charcoal",
              hideLabel && "sr-only"
            )}
          >
            {label}
          </label>
        )}

        <div className="relative flex items-center">
          {resolvedLeadingIcon && (
            <span
              className="pointer-events-none absolute left-3.5 inline-flex items-center justify-center text-secondary"
              aria-hidden="true"
            >
              {resolvedLeadingIcon}
            </span>
          )}

          <input
            ref={ref}
            id={inputId}
            type={type}
            disabled={disabled}
            aria-invalid={hasError || undefined}
            aria-describedby={hasError || helperText ? messageId : undefined}
            className={cn(
              "min-h-12 w-full rounded-[12px] border bg-surface px-3.5 py-3 text-sm leading-5 text-charcoal placeholder:text-secondary/80 transition-colors duration-150",
              "focus-visible:outline-2 focus-visible:outline-offset-0",
              hasError
                ? "border-danger focus-visible:border-danger focus-visible:outline-danger"
                : "border-border-control hover:border-forest focus-visible:border-forest focus-visible:outline-forest",
              "disabled:bg-disabled-bg disabled:border-border-subtle disabled:text-disabled-fg disabled:cursor-not-allowed",
              resolvedLeadingIcon ? "pl-10" : undefined,
              trailingSlot ? "pr-11" : undefined,
              className
            )}
            {...props}
          />

          {trailingSlot && (
            <span className="absolute right-2 inline-flex items-center">
              {trailingSlot}
            </span>
          )}
        </div>

        {hasError ? (
          <p
            id={messageId}
            role="alert"
            className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-danger-fg"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        ) : helperText ? (
          <p id={messageId} className="mt-1.5 text-xs text-secondary">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = "Input";
