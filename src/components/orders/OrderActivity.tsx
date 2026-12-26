import { Clock } from "lucide-react";
import { cn } from "@/components/ui";
import { formatDateTime, formatStatusLabel } from "@/lib/format";
import { getStepIcon } from "./orders-helpers";

export interface OrderActivityProps {
  events: {
    previous_status: string | null;
    new_status: string;
    event_source: string;
    created_at: string;
  }[];
}

export function OrderActivity({ events }: OrderActivityProps) {
  // Sort newest first while keeping a stable reverse tie-breaker for identical timestamps.
  const orderedEvents = events
    .map((event, originalIndex) => ({ event, originalIndex }))
    .sort((a, b) => {
      const timeDiff =
        new Date(b.event.created_at).getTime() -
        new Date(a.event.created_at).getTime();
      if (Number.isFinite(timeDiff) && timeDiff !== 0) return timeDiff;
      return b.originalIndex - a.originalIndex;
    });

  return (
    <section
      aria-labelledby="activity-heading"
      className="rounded-[16px] border border-border-subtle bg-surface p-3.5 shadow-card md:rounded-[24px] md:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-forest">
            Order activity
          </p>
          <h2
            id="activity-heading"
            className="mt-1.5 text-balance font-heading text-xl font-bold tracking-tight text-charcoal sm:text-2xl"
          >
            Every step so far
          </h2>
          <p className="mt-1.5 text-pretty text-sm text-secondary">
            A running log from your order record, newest first.
          </p>
        </div>

        <p className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-semibold text-charcoal">
          <Clock aria-hidden="true" className="size-3.5 text-forest" />
          {orderedEvents.length}{" "}
          {orderedEvents.length === 1 ? "update" : "updates"}
        </p>
      </div>

      {orderedEvents.length === 0 ? (
        <p className="mt-6 rounded-[16px] border border-dashed border-border-subtle bg-canvas/60 px-4 py-5 text-sm text-secondary">
          No tracking events recorded yet. Tap Refresh tracking to check for
          updates.
        </p>
      ) : (
        <ol className="mt-7">
          {orderedEvents.map(({ event, originalIndex }, index) => {
            const isLatest = index === 0;
            const isLast = index === orderedEvents.length - 1;
            const isCancelledEvent =
              event.new_status.toUpperCase() === "CANCELLED";
            const EventIcon = getStepIcon(event.new_status);
            const title = formatStatusLabel(event.new_status);
            const description = event.previous_status
              ? `Status updated from ${formatStatusLabel(event.previous_status)} to ${title}.`
              : `Recorded as ${title}.`;
            const sourceLabel = formatStatusLabel(event.event_source);

            return (
              <li
                key={`${event.created_at}-${event.new_status}-${originalIndex}`}
                className="flex gap-4 sm:gap-5"
              >
                <div className="flex flex-col items-center">
                  <span
                    className={cn(
                      "relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full sm:size-10",
                      isCancelledEvent
                        ? "bg-danger-bg text-danger-fg ring-4 ring-danger-bg/60"
                        : isLatest
                          ? "bg-lime text-forest ring-4 ring-lime-soft"
                          : "bg-lime-soft text-forest"
                    )}
                  >
                    <EventIcon
                      aria-hidden="true"
                      className="size-[18px] sm:size-5"
                      strokeWidth={2}
                    />
                  </span>
                  {!isLast ? (
                    <span
                      aria-hidden="true"
                      className="w-px flex-1 bg-border-subtle"
                    />
                  ) : null}
                </div>

                <div className={cn("min-w-0 flex-1 pt-2", !isLast && "pb-7")}>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                    <div className="min-w-0">
                      <h3
                        className={cn(
                          "text-pretty text-[15px] font-semibold leading-snug",
                          isCancelledEvent ? "text-danger-fg" : "text-charcoal"
                        )}
                      >
                        {isLatest ? (
                          <span className="sr-only">Latest update: </span>
                        ) : null}
                        {title}
                      </h3>
                      <p className="mt-1 max-w-[62ch] text-pretty text-sm leading-relaxed text-secondary">
                        {description}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1.5 sm:flex-col sm:items-end sm:gap-1.5">
                      <time
                        dateTime={event.created_at}
                        className="text-xs tabular-nums text-secondary"
                      >
                        {formatDateTime(event.created_at)}
                      </time>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-2.5 py-1 text-[11px] font-semibold text-charcoal">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "size-1.5 rounded-full",
                            isCancelledEvent
                              ? "bg-danger-fg"
                              : isLatest
                                ? "bg-lime-deep"
                                : "bg-forest"
                          )}
                        />
                        {sourceLabel}
                      </span>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
