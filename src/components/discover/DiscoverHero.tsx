"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import {
  ArrowRight,
  Coffee,
  Croissant,
  IceCreamBowl,
  Pizza,
  Salad,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/components/ui";

export interface DiscoverHeroAction {
  label: string;
  href?: string;
  onClick?: () => void;
}

export interface DiscoverHeroProps {
  id?: string;
  eyebrow?: string;
  title: ReactNode;
  description?: string;
  primaryAction?: DiscoverHeroAction;
  secondaryAction?: DiscoverHeroAction;
  categories?: readonly string[];
  className?: string;
}

interface HeroTile {
  icon: LucideIcon;
  accent?: boolean;
}

const HERO_TILES: HeroTile[] = [
  { icon: Coffee },
  { icon: Pizza },
  { icon: Salad },
  { icon: IceCreamBowl },
  { icon: UtensilsCrossed, accent: true },
  { icon: Croissant },
];

export function DiscoverHero({
  id = "discover-hero",
  eyebrow = "Dish-first discovery",
  title,
  description,
  primaryAction = { label: "Explore kitchens", href: "#restaurants" },
  secondaryAction,
  categories = [],
  className,
}: DiscoverHeroProps) {
  const headingId = `${id}-title`;
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  return (
    <section
      data-surface="forest"
      aria-labelledby={headingId}
      className={cn(
        "relative isolate overflow-hidden rounded-[24px] bg-forest text-canvas shadow-card",
        className
      )}
    >
      <div
        className={cn(
          "relative overflow-hidden",
          heroImgFailed
            ? "grid gap-10 px-6 py-10 sm:px-10 sm:py-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center lg:gap-12 lg:px-14 lg:py-16"
            : "flex flex-col lg:min-h-[380px] lg:justify-center"
        )}
      >
        {heroImgFailed ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 hidden w-3/5 bg-[radial-gradient(rgba(201,239,120,0.16)_1px,transparent_1px)] bg-[length:18px_18px] [mask-image:linear-gradient(to_left,black,transparent)] lg:block"
          />
        ) : (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 hidden w-2/5 bg-[radial-gradient(rgba(201,239,120,0.08)_1px,transparent_1px)] bg-[length:20px_20px] [mask-image:linear-gradient(to_right,black,transparent)] lg:block"
          />
        )}

        <div
          className={cn(
            "relative z-10 min-w-0",
            !heroImgFailed &&
              "px-6 pb-7 pt-9 sm:px-10 sm:pb-9 sm:pt-12 lg:max-w-[54%] lg:px-14 lg:py-14 xl:max-w-[52%] xl:py-16"
          )}
        >
          <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-lime">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-lime" />
            {eyebrow}
          </p>

          <h1
            id={headingId}
            className="mt-5 text-balance font-heading text-4xl font-extrabold leading-[1.05] tracking-[-0.025em] text-canvas sm:text-5xl lg:text-[3.25rem]"
          >
            {title}
          </h1>

          {description ? (
            <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-mist">
              {description}
            </p>
          ) : null}

          {primaryAction || secondaryAction ? (
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2">
              {primaryAction ? (
                primaryAction.onClick ? (
                  <button
                    type="button"
                    onClick={primaryAction.onClick}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[12px] bg-lime px-5 text-sm font-semibold text-forest transition-colors hover:bg-lime-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
                  >
                    {primaryAction.label}
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </button>
                ) : (
                  <a
                    href={primaryAction.href ?? "#restaurants"}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[12px] bg-lime px-5 text-sm font-semibold text-forest transition-colors hover:bg-lime-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
                  >
                    {primaryAction.label}
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </a>
                )
              ) : null}

              {secondaryAction ? (
                secondaryAction.onClick ? (
                  <button
                    type="button"
                    onClick={secondaryAction.onClick}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-[12px] px-1 text-sm font-medium text-mist underline decoration-lime/50 underline-offset-4 transition-colors hover:text-canvas hover:decoration-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
                  >
                    {secondaryAction.label}
                  </button>
                ) : (
                  <a
                    href={secondaryAction.href}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-[12px] px-1 text-sm font-medium text-mist underline decoration-lime/50 underline-offset-4 transition-colors hover:text-canvas hover:decoration-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
                  >
                    {secondaryAction.label}
                  </a>
                )
              ) : null}
            </div>
          ) : null}
        </div>

        {heroImgFailed ? (
          <div
            aria-hidden="true"
            className="grid grid-cols-6 gap-2 sm:gap-3 lg:grid-cols-3 lg:gap-3.5"
          >
            {HERO_TILES.map(({ icon: Icon, accent }, index) => (
              <div
                key={index}
                className={cn(
                  "flex aspect-square items-center justify-center rounded-[16px] border",
                  accent
                    ? "border-lime bg-lime text-forest"
                    : "border-lime/15 bg-forest-soft/70 text-lime/80"
                )}
              >
                <Icon className="h-5 w-5 sm:h-6 sm:w-6 lg:h-8 lg:w-8" strokeWidth={1.6} />
              </div>
            ))}
          </div>
        ) : (
          <div className="relative aspect-[16/9] w-full overflow-hidden border-t border-lime/15 bg-forest-soft lg:absolute lg:inset-y-0 lg:right-0 lg:aspect-auto lg:w-[58%] lg:border-t-0 xl:w-[62%]">
            <Image
              src="/images/discover/hero-feast.jpg"
              alt="Indian curry, garlic naan, jeera rice, and fresh chutneys served on a deep green linen table"
              fill
              priority
              sizes="(max-width: 1023px) 100vw, 800px"
              onError={() => setHeroImgFailed(true)}
              className="object-cover object-[76%_center] lg:object-right"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(to_right,#103D2C_0%,rgba(16,61,44,0.96)_24%,rgba(16,61,44,0.7)_42%,rgba(16,61,44,0.14)_68%,rgba(16,61,44,0)_88%)] lg:block"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-b from-forest/35 via-transparent to-forest/20 lg:hidden"
            />
          </div>
        )}
      </div>

      {categories.length > 0 ? (
        <div className="relative border-t border-lime/15 px-6 py-5 sm:px-10 lg:px-14">
          <ul className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-mist">
            {categories.map((category, index) => (
              <li key={category} className="flex items-center gap-3">
                {category}
                {index < categories.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className="h-1 w-1 rounded-full bg-lime/60"
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
