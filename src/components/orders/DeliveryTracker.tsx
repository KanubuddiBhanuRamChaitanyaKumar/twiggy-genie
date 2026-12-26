import { Check, XCircle } from "lucide-react";
import { cn } from "@/components/ui";
import { ORDER_PROGRESS_STEPS } from "@/lib/constants";
import { formatStatusLabel, formatTime } from "@/lib/format";
import { getProgressStepIndex, getStepIcon } from "./orders-helpers";

type StepState = "complete" | "current" | "upcoming";

export interface DeliveryTrackerProps {
  status: string;
  restaurantId: string;
  estimatedDelivery: string | null;
  events: {
    previous_status: string | null;
    new_status: string;
    event_source: string;
    created_at: string;
  }[];
}

export function DeliveryTracker({
  status,
  restaurantId,
  estimatedDelivery,
  events,
}: DeliveryTrackerProps) {
  const upperStatus = status.toUpperCase();
  const isCancelled = upperStatus === "CANCELLED";
  const isDelivered = upperStatus === "DELIVERED";
  const activeStepIndex = getProgressStepIndex(status);
  const statusLabel = formatStatusLabel(status);

  // Map the latest timestamp recorded for each milestone status strictly from real events.
  const milestoneTimeByStatus = new Map<string, string>();
  for (const event of events) {
    const key = event.new_status.toUpperCase();
    const prev = milestoneTimeByStatus.get(key);
    if (!prev || new Date(event.created_at) > new Date(prev)) {
      milestoneTimeByStatus.set(key, event.created_at);
    }
  }

  const steps = ORDER_PROGRESS_STEPS.map((step, index) => {
    let state: StepState = "upcoming";
    if (isDelivered || activeStepIndex > index) {
      state = "complete";
    } else if (activeStepIndex === index) {
      state = "current";
    }

    const recordedAt =
      milestoneTimeByStatus.get(step.key) ??
      (step.key === "CONFIRMED"
        ? milestoneTimeByStatus.get("ACCEPTED")
        : undefined);
    let caption = "Pending";
    if (recordedAt) {
      caption = formatTime(recordedAt);
    } else if (state === "current") {
      caption = "In progress";
    } else if (step.key === "DELIVERED" && estimatedDelivery) {
      caption = `Est. ${formatTime(estimatedDelivery)}`;
    } else if (state === "complete") {
      caption = "Completed";
    }

    return {
      key: step.key,
      label: step.label,
      state,
      caption,
      icon: getStepIcon(step.key),
    };
  });

  const stepPillLabel = isCancelled
    ? "Order cancelled"
    : activeStepIndex >= 0
      ? `Step ${activeStepIndex + 1} of ${ORDER_PROGRESS_STEPS.length} · ${statusLabel}`
      : `Awaiting confirmation · ${statusLabel}`;

  return (
    <section
      aria-labelledby="tracking-heading"
      className="rounded-[16px] border border-border-subtle bg-surface p-3.5 shadow-card md:rounded-[24px] md:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-forest">
            Live progress
          </p>
          <h2
            id="tracking-heading"
            className="mt-1.5 text-balance font-heading text-xl font-bold tracking-tight text-charcoal sm:text-2xl"
          >
            Delivery tracking
          </h2>
          <p className="mt-1.5 text-pretty text-sm text-secondary">
            Live milestones for restaurant {restaurantId} from your order record.
          </p>
        </div>

        <p
          className={cn(
            "inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold",
            isCancelled
              ? "border-danger-border bg-danger-bg text-danger-fg"
              : "border-border-subtle bg-canvas text-charcoal"
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "size-1.5 rounded-full",
              isCancelled
                ? "bg-danger-fg"
                : isDelivered
                  ? "bg-forest"
                  : "bg-forest motion-safe:animate-pulse"
            )}
          />
          {stepPillLabel}
        </p>
      </div>

      {isCancelled ? (
        <div
          role="status"
          className="mt-6 flex items-start gap-3 rounded-[16px] border border-danger-border bg-danger-bg p-4 text-sm text-danger-fg"
        >
          <XCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-heading font-bold">Order cancelled</p>
            <p className="mt-0.5 text-xs leading-relaxed">
              This order is no longer being prepared or delivered.
            </p>
          </div>
        </div>
      ) : (
        <>
          {activeStepIndex === -1 ? (
            <p className="mt-5 rounded-[12px] border border-border-subtle bg-subtle/70 px-3.5 py-2.5 text-xs font-medium text-forest">
              Order received — waiting for restaurant confirmation.
            </p>
          ) : null}

          <ol className="mt-5 grid grid-cols-4 md:mt-10">
            {steps.map((step, index) => {
              const nextStep = steps[index + 1];
              const connectorReached = nextStep
                ? nextStep.state !== "upcoming"
                : false;
              const StepIcon = step.icon;
              const stateLabel =
                step.state === "complete"
                  ? "completed"
                  : step.state === "current"
                    ? "current step"
                    : "upcoming";

              return (
                <li
                  key={step.key}
                  aria-current={step.state === "current" ? "step" : undefined}
                  className="relative flex flex-col items-center px-0.5 text-center sm:px-2"
                >
                  {nextStep ? (
                    <span
                      aria-hidden="true"
                      className="absolute left-1/2 top-5 h-[3px] w-full -translate-y-1/2 overflow-hidden rounded-full bg-border-subtle sm:top-6"
                    >
                      {connectorReached ? (
                        <span
                          className="block h-full w-full origin-left rounded-full bg-forest motion-safe:animate-[twiggy-grow_0.7s_cubic-bezier(0.22,1,0.36,1)_both]"
                          style={{ animationDelay: `${index * 140}ms` }}
                        />
                      ) : null}
                    </span>
                  ) : null}

                  <span
                    className={cn(
                      "relative z-10 flex size-10 items-center justify-center rounded-full ring-4 ring-surface sm:size-12",
                      step.state === "complete" && "bg-forest text-lime",
                      step.state === "current" && "bg-lime text-forest",
                      step.state === "upcoming" && "bg-subtle text-secondary"
                    )}
                  >
                    {step.state === "current" ? (
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full border-2 border-lime motion-safe:animate-[twiggy-halo_2.4s_ease-out_infinite]"
                      />
                    ) : null}

                    <StepIcon
                      aria-hidden="true"
                      className="size-[18px] sm:size-5"
                      strokeWidth={step.state === "upcoming" ? 1.8 : 2.1}
                    />

                    {step.state === "complete" ? (
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-1 -right-1 flex size-[18px] items-center justify-center rounded-full bg-lime text-forest ring-2 ring-surface"
                      >
                        <Check className="size-3" strokeWidth={3} />
                      </span>
                    ) : null}
                  </span>

                  <span className="sr-only">
                    Step {index + 1}, {stateLabel}:{" "}
                  </span>
                  <p
                    className={cn(
                      "mt-3.5 text-[11px] leading-snug sm:mt-4 sm:text-sm",
                      step.state === "current"
                        ? "font-bold text-charcoal"
                        : step.state === "complete"
                          ? "font-semibold text-charcoal"
                          : "font-medium text-secondary"
                    )}
                  >
                    {step.label}
                  </p>
                  <p
                    className={cn(
                      "mt-1 text-[10px] tabular-nums sm:text-xs",
                      step.state === "current"
                        ? "font-semibold text-forest"
                        : "text-secondary"
                    )}
                  >
                    {step.caption}
                  </p>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
