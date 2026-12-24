"use client";

import { Eye, EyeOff, type LucideIcon } from "lucide-react";
import {
  forwardRef,
  useId,
  useState,
  type InputHTMLAttributes,
} from "react";
import { cn } from "@/components/ui";

export interface AuthFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "className"> {
  label: string;
  icon: LucideIcon;
  error?: string;
  showPassword?: boolean;
  onTogglePassword?: () => void;
}

/**
 * Icon-led authentication input matching the original Twiggy Genie UI prototype.
 * Preserves accessible labeling, disabled states, and password visibility toggle.
 */
export const AuthField = forwardRef<HTMLInputElement, AuthFieldProps>(
  function AuthField(
    {
      label,
      icon: Icon,
      error,
      id,
      type = "text",
      disabled,
      showPassword,
      onTogglePassword,
      ...props
    },
    ref
  ) {
    const generatedId = useId();
    const fieldId = id ?? generatedId;
    const errorId = `${fieldId}-error`;
    const isPassword = type === "password";
    const [internalRevealed, setInternalRevealed] = useState(false);

    const revealed =
      typeof showPassword === "boolean" ? showPassword : internalRevealed;
    const handleToggle = () => {
      if (onTogglePassword) {
        onTogglePassword();
      } else {
        setInternalRevealed((previous) => !previous);
      }
    };

    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={fieldId} className="sr-only">
          {label}
        </label>

        <div className="relative">
          <Icon
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2",
              error ? "text-danger" : "text-forest"
            )}
            strokeWidth={2}
          />
          <input
            ref={ref}
            id={fieldId}
            type={isPassword ? (revealed ? "text" : "password") : type}
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className={cn(
              "h-12 w-full rounded-[12px] border bg-surface pl-12 text-[15px] font-medium text-charcoal outline-none transition-[border-color,box-shadow,background-color] placeholder:font-medium placeholder:text-secondary disabled:cursor-not-allowed disabled:bg-disabled-bg disabled:text-disabled-fg sm:h-[54px]",
              isPassword ? "pr-14" : "pr-4",
              error
                ? "border-danger hover:border-danger focus:border-danger focus:shadow-field-error"
                : "border-field-border hover:border-forest/40 focus:border-forest focus:shadow-field-focus"
            )}
            {...props}
          />

          {isPassword ? (
            <button
              type="button"
              disabled={disabled}
              onClick={handleToggle}
              aria-label={
                revealed
                  ? `Hide ${label.toLowerCase()}`
                  : `Show ${label.toLowerCase()}`
              }
              aria-pressed={revealed}
              aria-controls={fieldId}
              className="absolute right-1.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-[10px] text-secondary transition-colors hover:bg-subtle hover:text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest disabled:cursor-not-allowed"
            >
              {revealed ? (
                <EyeOff aria-hidden="true" className="h-5 w-5" strokeWidth={2} />
              ) : (
                <Eye aria-hidden="true" className="h-5 w-5" strokeWidth={2} />
              )}
            </button>
          ) : null}
        </div>

        {error ? (
          <p
            id={errorId}
            role="alert"
            className="pl-1 text-[13px] font-medium leading-5 text-danger"
          >
            {error}
          </p>
        ) : null}
      </div>
    );
  }
);
