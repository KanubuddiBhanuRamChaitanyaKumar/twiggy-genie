import { forwardRef, useId, type SelectHTMLAttributes } from "react";
import { AlertCircle, ChevronDown } from "lucide-react";
import { cn } from "./cn";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hideLabel?: boolean;
  helperText?: string;
  error?: string;
  options?: ReadonlyArray<SelectOption>;
  containerClassName?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      label,
      hideLabel = false,
      helperText,
      error,
      options,
      id,
      className,
      containerClassName,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const selectId = id ?? generatedId;
    const messageId = `${selectId}-message`;
    const hasError = Boolean(error);

    return (
      <div className={cn("w-full min-w-0", containerClassName)}>
        {label && (
          <label
            htmlFor={selectId}
            className={cn(
              "mb-2 block text-sm font-semibold leading-5 text-charcoal",
              hideLabel && "sr-only"
            )}
          >
            {label}
          </label>
        )}

        <div className="relative flex items-center">
          <select
            ref={ref}
            id={selectId}
            disabled={disabled}
            aria-invalid={hasError || undefined}
            aria-describedby={hasError || helperText ? messageId : undefined}
            className={cn(
              "min-h-12 w-full appearance-none rounded-[12px] border bg-surface py-3 pl-3.5 pr-10 text-sm leading-5 text-charcoal transition-colors duration-150",
              "focus-visible:outline-2 focus-visible:outline-offset-0",
              hasError
                ? "border-danger focus-visible:border-danger focus-visible:outline-danger"
                : "border-border-control hover:border-forest focus-visible:border-forest focus-visible:outline-forest",
              "disabled:bg-disabled-bg disabled:border-border-subtle disabled:text-disabled-fg disabled:cursor-not-allowed",
              className
            )}
            {...props}
          >
            {options
              ? options.map((option) => (
                  <option
                    key={option.value}
                    value={option.value}
                    disabled={option.disabled}
                  >
                    {option.label}
                  </option>
                ))
              : children}
          </select>

          <ChevronDown
            className={cn(
              "pointer-events-none absolute right-3.5 h-4 w-4 shrink-0",
              disabled ? "text-disabled-fg" : "text-forest"
            )}
            aria-hidden="true"
          />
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

Select.displayName = "Select";
