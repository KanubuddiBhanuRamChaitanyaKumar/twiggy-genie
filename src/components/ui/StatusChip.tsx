import {
  Check,
  Clock,
  ShoppingBag,
  X,
} from "lucide-react";
import { ORDER_STATUS_META } from "@/lib/constants";
import { formatStatusLabel } from "@/lib/format";
import { Badge, type BadgeTone } from "./Badge";

export interface StatusChipProps {
  status: string;
  className?: string;
}

function getStatusIcon(status: string) {
  switch (status.toUpperCase()) {
    case "PREPARING":
      return <Clock className="h-3.5 w-3.5" />;
    case "OUT_FOR_DELIVERY":
      return <ShoppingBag className="h-3.5 w-3.5" />;
    case "CANCELLED":
      return <X className="h-3.5 w-3.5" />;
    case "PLACED":
    case "CONFIRMED":
    case "DELIVERED":
    default:
      return <Check className="h-3.5 w-3.5" />;
  }
}

export function StatusChip({ status, className }: StatusChipProps) {
  const upper = status.toUpperCase() as keyof typeof ORDER_STATUS_META;
  const meta = ORDER_STATUS_META[upper];
  const label = meta?.label ?? formatStatusLabel(status);
  const tone: BadgeTone = meta?.tone ?? "neutral";

  return (
    <Badge
      tone={tone}
      icon={getStatusIcon(upper)}
      className={className}
    >
      {label}
    </Badge>
  );
}
