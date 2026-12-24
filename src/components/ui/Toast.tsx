import {
  AlertCircle,
  AlertTriangle,
  Check,
  Info,
  X,
} from "lucide-react";
import { cn } from "./cn";

export type ToastTone = "success" | "error" | "warning" | "info";

export interface ToastProps {
  tone?: ToastTone;
  message: string;
  onDismiss?: () => void;
  className?: string;
}

const TONE_STYLES: Record<
  ToastTone,
  { container: string; iconColor: string; dismissHover: string }
> = {
  success: {
    container: "bg-success-bg border-success-border text-success-fg",
    iconColor: "text-success-fg",
    dismissHover: "hover:bg-[#d6e9dc]",
  },
  error: {
    container: "bg-danger-bg border-danger-border text-danger-fg",
    iconColor: "text-danger-fg",
    dismissHover: "hover:bg-[#f4d7d1]",
  },
  warning: {
    container: "bg-warning-bg border-warning-border text-warning-fg",
    iconColor: "text-warning-fg",
    dismissHover: "hover:bg-[#f2dbc0]",
  },
  info: {
    container: "bg-subtle border-border-subtle text-charcoal",
    iconColor: "text-forest",
    dismissHover: "hover:bg-[#e5e4dc]",
  },
};

function ToastIcon({ tone }: { tone: ToastTone }) {
  switch (tone) {
    case "error":
      return <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "warning":
      return <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "info":
      return <Info className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "success":
    default:
      return <Check className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
}

export function Toast({
  tone = "success",
  message,
  onDismiss,
  className,
}: ToastProps) {
  const styles = TONE_STYLES[tone];
  const isAssertive = tone === "error";

  return (
    <div
      role={isAssertive ? "alert" : "status"}
      aria-live={isAssertive ? "assertive" : "polite"}
      className={cn(
        "flex items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-sm font-medium shadow-raised",
        styles.container,
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span className={styles.iconColor}>
          <ToastIcon tone={tone} />
        </span>
        <span className="min-w-0 break-words">{message}</span>
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className={cn(
            "inline-flex h-11 w-11 -my-2 -mr-2 shrink-0 items-center justify-center rounded-[10px] transition-colors duration-150",
            "focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-forest",
            styles.dismissHover
          )}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
