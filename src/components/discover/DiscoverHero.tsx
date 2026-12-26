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
        "relative isolate overflow-hidden rounded-[18px] bg-forest text-canvas shadow-card md:rounded-[24px]",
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
              "px-4 pb-3.5 pt-4 md:px-10 md:pb-9 md:pt-12 lg:max-w-[54%] lg:px-14 lg:py-14 xl:max-w-[52%] xl:py-16"
          )}
        >
          <p className="inline-flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-lime md:gap-2 md:text-[11px] md:tracking-[0.2em]">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-lime" />
            {eyebrow}
          </p>

          <h1
            id={headingId}
            className="mt-2 text-balance font-heading text-[1.45rem] font-extrabold leading-[1.15] tracking-[-0.02em] text-canvas md:mt-5 md:text-5xl md:leading-[1.05] md:tracking-[-0.025em] lg:text-[3.25rem]"
          >
            {title}
          </h1>

          {description ? (
            <p className="mt-2 line-clamp-2 max-w-xl text-pretty text-[12.5px] leading-snug text-mist md:mt-5 md:line-clamp-none md:text-base md:leading-relaxed">
              {description}
            </p>
          ) : null}

          {primaryAction || secondaryAction ? (
            <div className="mt-3.5 flex flex-nowrap items-center gap-x-3 gap-y-2 md:mt-8 md:flex-wrap md:gap-x-6">
              {primaryAction ? (
                primaryAction.onClick ? (
                  <button
                    type="button"
                    onClick={primaryAction.onClick}
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-[11px] bg-lime px-3.5 text-[12.5px] font-semibold text-forest transition-colors hover:bg-lime-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime md:min-h-12 md:flex-none md:gap-2 md:rounded-[12px] md:px-5 md:text-sm"
                  >
                    {primaryAction.label}
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 md:h-4 md:w-4" />
                  </button>
                ) : (
                  <a
                    href={primaryAction.href ?? "#restaurants"}
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-[11px] bg-lime px-3.5 text-[12.5px] font-semibold text-forest transition-colors hover:bg-lime-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime md:min-h-12 md:flex-none md:gap-2 md:rounded-[12px] md:px-5 md:text-sm"
                  >
                    {primaryAction.label}
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 md:h-4 md:w-4" />
                  </a>
                )
              ) : null}

              {secondaryAction ? (
                secondaryAction.onClick ? (
                  <button
                    type="button"
                    onClick={secondaryAction.onClick}
                    className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-[11px] px-1 text-[12px] font-medium whitespace-nowrap text-mist underline decoration-lime/50 underline-offset-4 transition-colors hover:text-canvas hover:decoration-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime md:min-h-11 md:gap-1.5 md:rounded-[12px] md:text-sm"
                  >
                    {secondaryAction.label}
                  </button>
                ) : (
                  <a
                    href={secondaryAction.href}
                    className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-[11px] px-1 text-[12px] font-medium whitespace-nowrap text-mist underline decoration-lime/50 underline-offset-4 transition-colors hover:text-canvas hover:decoration-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime md:min-h-11 md:gap-1.5 md:rounded-[12px] md:text-sm"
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
          <div className="relative hidden aspect-[16/9] w-full overflow-hidden border-t border-lime/15 bg-forest-soft md:block lg:absolute lg:inset-y-0 lg:right-0 lg:aspect-auto lg:w-[58%] lg:border-t-0 xl:w-[62%]">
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
        <div className="relative border-t border-lime/15 px-4 py-2.5 md:px-10 md:py-5 lg:px-14">
          <ul className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto whitespace-nowrap text-[11.5px] text-mist md:flex-wrap md:gap-x-3 md:gap-y-1.5 md:overflow-visible md:text-sm">
            {categories.map((category, index) => (
              <li
                key={category}
                className="flex shrink-0 items-center rounded-full border border-lime/20 bg-white/[0.07] px-2.5 py-1 md:gap-3 md:rounded-none md:border-0 md:bg-transparent md:p-0"
              >
                {category}
                {index < categories.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className="hidden h-1 w-1 rounded-full bg-lime/60 md:inline-block"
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
