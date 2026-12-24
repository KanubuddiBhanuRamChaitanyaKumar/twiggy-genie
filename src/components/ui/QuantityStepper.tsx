import { Minus, Plus } from "lucide-react";
import { cn } from "./cn";

export interface QuantityStepperProps {
  value: number;
  onChange: (nextValue: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  itemName?: string;
  className?: string;
}

export function QuantityStepper({
  value,
  onChange,
  min = 0,
  max = 50,
  disabled = false,
  itemName,
  className,
}: QuantityStepperProps) {
  const canDecrease = !disabled && value > min;
  const canIncrease = !disabled && value < max;
  const labelSuffix = itemName ? ` for ${itemName}` : "";

  return (
    <div
      role="group"
      aria-label={`Quantity${labelSuffix}`}
      className={cn(
        "inline-flex items-center rounded-[12px] bg-success-bg p-0.5 text-forest",
        disabled && "bg-disabled-bg text-disabled-fg",
        className
      )}
    >
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        disabled={!canDecrease}
        aria-label={`Decrease quantity${labelSuffix}`}
        className={cn(
          "inline-flex h-11 w-11 items-center justify-center rounded-[10px] transition-colors duration-150",
          "hover:bg-[#d6e9dc] active:bg-[#c5e0ce]",
          "focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-forest",
          "disabled:text-disabled-fg disabled:hover:bg-transparent disabled:cursor-not-allowed"
        )}
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </button>

      <span
        aria-live="polite"
        className="min-w-8 text-center text-sm font-semibold tabular-nums"
      >
        {value}
      </span>

      <button
        type="button"
        onClick={() => onChange(value + 1)}
        disabled={!canIncrease}
        aria-label={`Increase quantity${labelSuffix}`}
        className={cn(
          "inline-flex h-11 w-11 items-center justify-center rounded-[10px] transition-colors duration-150",
          "hover:bg-[#d6e9dc] active:bg-[#c5e0ce]",
          "focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-forest",
          "disabled:text-disabled-fg disabled:hover:bg-transparent disabled:cursor-not-allowed"
        )}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
