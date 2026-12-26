import {
  Bike,
  ChefHat,
  ClipboardCheck,
  Clock,
  PackageCheck,
  XCircle,
  type LucideIcon,
} from "lucide-react";

export const FOCUS_RING_ON_DARK =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-forest";

export function getProgressStepIndex(status: string): number {
  switch (status.toUpperCase()) {
    case "DELIVERED":
      return 3;
    case "OUT_FOR_DELIVERY":
      return 2;
    case "PREPARING":
      return 1;
    case "ACCEPTED":
    case "CONFIRMED":
      return 0;
    default:
      return -1;
  }
}

export function getStepIcon(status: string): LucideIcon {
  switch (status.toUpperCase()) {
    case "ACCEPTED":
    case "CONFIRMED":
    case "PLACED":
      return ClipboardCheck;
    case "PREPARING":
      return ChefHat;
    case "OUT_FOR_DELIVERY":
      return Bike;
    case "DELIVERED":
      return PackageCheck;
    case "CANCELLED":
      return XCircle;
    default:
      return Clock;
  }
}

export function getStatusHeadlineParts(status: string): {
  lead: string;
  accent: string;
} {
  switch (status.toUpperCase()) {
    case "PLACED":
      return { lead: "Your order is", accent: "placed." };
    case "ACCEPTED":
      return { lead: "Your order is", accent: "accepted." };
    case "CONFIRMED":
      return { lead: "Your order is", accent: "confirmed." };
    case "PREPARING":
      return { lead: "Your food is", accent: "being prepared." };
    case "OUT_FOR_DELIVERY":
      return { lead: "Your order is", accent: "on its way." };
    case "DELIVERED":
      return { lead: "Your order has", accent: "been delivered." };
    case "CANCELLED":
      return { lead: "Your order was", accent: "cancelled." };
    default:
      return { lead: "Your order is", accent: "in progress." };
  }
}

export function getStatusDescription(status: string): string {
  switch (status.toUpperCase()) {
    case "PLACED":
      return "Your order has been received. Refresh tracking for live confirmation and kitchen updates.";
    case "ACCEPTED":
    case "CONFIRMED":
      return "The restaurant has accepted your order and will begin preparing your meal shortly.";
    case "PREPARING":
      return "The kitchen is freshly preparing your meal right now. Refresh tracking for delivery updates.";
    case "OUT_FOR_DELIVERY":
      return "Your meal is on its way to your delivery address. Keep an eye out for your order.";
    case "DELIVERED":
      return "Your order has been delivered. Enjoy your meal!";
    case "CANCELLED":
      return "This order has been cancelled and is no longer being prepared or delivered.";
    default:
      return "Track live status updates and delivery milestones from your order record below.";
  }
}

export function isActiveOrderStatus(status: string): boolean {
  const upper = status.toUpperCase();
  return upper !== "DELIVERED" && upper !== "CANCELLED";
}

/**
 * Splits a formatted ISO timestamp into time digits + optional AM/PM period
 * for the hero ETA tile, using en-IN formatting so it matches `formatTime`.
 */
export function splitEtaTimeParts(
  isoDate: string | null | undefined
): { time: string; period: string } | null {
  if (!isoDate) return null;
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === "hour")?.value ?? "";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "";
  const dayPeriod = (parts.find((p) => p.type === "dayPeriod")?.value ?? "")
    .toUpperCase()
    .trim();

  if (!hour || !minute) return null;

  return {
    time: `${hour}:${minute}`,
    period: dayPeriod,
  };
}

/**
 * Clipboard helper with a hidden textarea fallback for restricted contexts.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the selection-based fallback below.
  }

  try {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.top = "0";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(field);
    return copied;
  } catch {
    return false;
  }
}
