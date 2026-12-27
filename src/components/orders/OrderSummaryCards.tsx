import {
  CircleCheck,
  Clock,
  ReceiptIndianRupee,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/components/ui";
import { ORDER_PROGRESS_STEPS } from "@/lib/constants";
import {
  formatCurrency,
  formatDateTime,
  formatStatusLabel,
  formatTime,
} from "@/lib/format";
import {
  getProgressStepIndex,
  getStepIcon,
  isActiveOrderStatus,
} from "./orders-helpers";

type IconTone = "lime" | "neutral" | "forest";
type BadgeKind = "live" | "paid" | "status" | "cancelled";

interface SummaryCardItem {
  id: string;
  label: string;
  value: string;
  meta: string;
  icon: LucideIcon;
  tone: IconTone;
  badge: { label: string; kind: BadgeKind };
}

const ICON_TONES: Record<IconTone, string> = {
  lime: "bg-lime-soft text-forest",
  neutral: "bg-subtle text-forest",
  forest: "bg-forest text-lime",
};

function SummaryBadge({ label, kind }: SummaryCardItem["badge"]) {
  if (kind === "live") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-lime-soft px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-forest">
        <span aria-hidden="true" className="relative flex size-1.5">
          <span className="absolute inline-flex size-full rounded-full bg-forest/60 motion-safe:animate-ping" />
          <span className="relative inline-flex size-1.5 rounded-full bg-forest" />
        </span>
        {label}
      </span>
    );
  }

  if (kind === "paid") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-subtle px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-forest">
        <CircleCheck aria-hidden="true" className="size-3.5" strokeWidth={2.2} />
        {label}
      </span>
    );
  }

  if (kind === "cancelled") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-danger-bg px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-danger-fg">
        <XCircle aria-hidden="true" className="size-3.5" strokeWidth={2.2} />
        {label}
      </span>
    );
  }

  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-lime px-2.5 py-1 text-[11px] font-bold text-forest">
      {label}
    </span>
  );
}

export interface OrderSummaryCardsProps {
  status: string;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  estimatedDelivery: string | null;
  deliveredAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export function OrderSummaryCards({
  status,
  subtotal,
  deliveryFee,
  totalAmount,
  estimatedDelivery,
  deliveredAt,
  createdAt,
  updatedAt,
}: OrderSummaryCardsProps) {
  const upperStatus = status.toUpperCase();
  const isCancelled = upperStatus === "CANCELLED";
  const isDelivered = upperStatus === "DELIVERED";
  const isActive = isActiveOrderStatus(status);
  const stepIndex = getProgressStepIndex(status);
  const statusLabel = formatStatusLabel(status);
  const StatusIcon = getStepIcon(status);

  const statusMeta = isCancelled
    ? `Updated ${formatDateTime(updatedAt)}`
    : stepIndex >= 0
      ? `Step ${stepIndex + 1} of ${ORDER_PROGRESS_STEPS.length} · Updated ${formatDateTime(updatedAt)}`
      : `Awaiting confirmation · Updated ${formatDateTime(updatedAt)}`;

  const thirdLabel = isDelivered
    ? "Delivered at"
    : isCancelled
      ? "Delivery"
      : "Estimated delivery";
  const etaValue = isCancelled
    ? "Cancelled"
    : isDelivered
      ? deliveredAt
        ? formatTime(deliveredAt)
        : "Completed"
      : formatTime(estimatedDelivery);

  const cards: SummaryCardItem[] = [
    {
      id: "status",
      label: "Current status",
      value: statusLabel,
      meta: statusMeta,
      icon: StatusIcon,
      tone: "lime",
      badge: isCancelled
        ? { label: "Cancelled", kind: "cancelled" }
        : isActive
          ? { label: "Live", kind: "live" }
          : { label: "Done", kind: "status" },
    },
    {
      id: "total",
      label: "Total paid",
      value: formatCurrency(totalAmount, { showDecimals: true }),
      meta: `Subtotal ${formatCurrency(subtotal)} · Delivery ${formatCurrency(deliveryFee)}`,
      icon: ReceiptIndianRupee,
      tone: "neutral",
      badge: isCancelled
        ? { label: "Cancelled", kind: "cancelled" }
        : { label: "Paid", kind: "paid" },
    },
    {
      id: "eta",
      label: thirdLabel,
      value: etaValue,
      meta: `Placed ${formatDateTime(createdAt)}`,
      icon: Clock,
      tone: "forest",
      badge: isCancelled
        ? { label: "Stopped", kind: "cancelled" }
        : isDelivered
          ? { label: "Done", kind: "status" }
          : { label: statusLabel, kind: "status" },
    },
  ];

  return (
    <section aria-label="Order summary">
      <ul className="grid gap-2.5 md:grid-cols-3 md:gap-4">
        {cards.map((card) => {
          const Icon = card.icon;

          return (
            <li
              key={card.id}
              className="rounded-[14px] border border-border-subtle bg-surface p-3.5 shadow-card md:rounded-[16px] md:p-6"
            >
              <div className="flex items-center justify-between gap-3">
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-[10px] md:size-11 md:rounded-[12px]",
                    ICON_TONES[card.tone]
                  )}
                >
                  <Icon className="size-4 md:size-5" strokeWidth={2} />
                </span>
                <SummaryBadge {...card.badge} />
              </div>

              <p className="mt-3 text-[11px] font-semibold text-secondary md:mt-5 md:text-[13px]">
                {card.label}
              </p>
              <p className="mt-0.5 break-words font-heading text-[1.25rem] font-extrabold leading-[1.15] tracking-[-0.02em] text-charcoal tabular-nums md:mt-1 md:text-[1.6rem] lg:text-[1.85rem]">
                {card.value}
              </p>
              <p className="mt-1 text-pretty text-xs leading-relaxed text-secondary md:mt-2 md:text-sm">
                {card.meta}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
