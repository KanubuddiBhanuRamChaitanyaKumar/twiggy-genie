const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const INR_PRECISE_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const TIME_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

const IST_TIME_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

export function formatCurrency(
  value: number | string | null | undefined,
  options?: { showDecimals?: boolean }
): string {
  const numeric = Number(value ?? 0);
  const safeValue = Number.isFinite(numeric) ? numeric : 0;

  if (options?.showDecimals) {
    return INR_PRECISE_FORMATTER.format(safeValue);
  }

  return INR_FORMATTER.format(safeValue);
}

export function formatTime(isoDate: string | Date | null | undefined): string {
  if (!isoDate) return "Not available";
  const date = isoDate instanceof Date ? isoDate : new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "Not available";
  return TIME_FORMATTER.format(date);
}

export function formatTimeIST(isoDate: string | Date | null | undefined): string {
  if (!isoDate) return "Not available";
  const date = isoDate instanceof Date ? isoDate : new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "Not available";
  return `${IST_TIME_FORMATTER.format(date).replace(/\b(am|pm)\b/i, (m) =>
    m.toUpperCase()
  )} IST`;
}

export function formatDateTime(
  isoDate: string | Date | null | undefined
): string {
  if (!isoDate) return "Not available";
  const date = isoDate instanceof Date ? isoDate : new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "Not available";
  return DATE_TIME_FORMATTER.format(date);
}

export function formatEtaWindow(
  etaIso: string | Date | null | undefined,
  bufferMinutes = 10
): string {
  if (!etaIso) return "Not available";
  const start = etaIso instanceof Date ? etaIso : new Date(etaIso);
  if (Number.isNaN(start.getTime())) return "Not available";
  const end = new Date(start.getTime() + bufferMinutes * 60 * 1000);
  return `${TIME_FORMATTER.format(start)}–${TIME_FORMATTER.format(end)}`;
}

export function formatStatusLabel(status: string | null | undefined): string {
  if (!status) return "Unknown";
  return status
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function formatPriceBand(priceBand: number | null | undefined): string {
  const count = Math.min(4, Math.max(1, Math.round(Number(priceBand ?? 1))));
  return "₹".repeat(count);
}

export function formatRating(rating: number | string | null | undefined): string {
  const numeric = Number(rating ?? 0);
  if (!Number.isFinite(numeric)) return "0.0";
  return numeric.toFixed(1);
}
