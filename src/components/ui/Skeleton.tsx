import type { HTMLAttributes } from "react";
import { cn } from "./cn";

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  rounded?: "tag" | "control" | "card" | "pill";
}

const ROUNDED_CLASSES = {
  tag: "rounded-[8px]",
  control: "rounded-[12px]",
  card: "rounded-[16px]",
  pill: "rounded-[999px]",
} as const;

export function Skeleton({
  rounded = "control",
  className,
  ...props
}: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("tg-skeleton", ROUNDED_CLASSES[rounded], className)}
      {...props}
    />
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-[16px] border border-border-subtle bg-surface p-4",
        className
      )}
    >
      <Skeleton rounded="control" className="h-36 w-full" />
      <Skeleton rounded="pill" className="mt-4 h-4 w-2/3" />
      <Skeleton rounded="pill" className="mt-2.5 h-3.5 w-1/2" />
    </div>
  );
}
