"use client";

import type { ReactNode } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { cn, formatPercent, formatSignedCurrency, pnlColor } from "@/lib/format";
import { Explain } from "./Explain";
import { Skeleton } from "./Skeleton";

export type DeltaFormat = "currency" | "percent" | "both";

export interface DeltaProps {
  value: number;
  /** Percent counterpart, shown when `format` is "percent" or "both". */
  percent?: number;
  format?: DeltaFormat;
  size?: "sm" | "md" | "lg";
  /** Hide the direction arrow. Only do this where the sign is unmistakable. */
  hideArrow?: boolean;
  className?: string;
}

const DELTA_SIZE = {
  sm: "text-xs",
  md: "text-sm",
  lg: "text-base",
} as const;

/**
 * A signed change. The arrow is not decoration — it is the second channel that
 * carries direction for anyone who cannot separate the green from the red.
 */
export function Delta({
  value,
  percent,
  format = "both",
  size = "md",
  hideArrow = false,
  className,
}: DeltaProps) {
  const Arrow = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : ArrowRight;
  const direction = value > 0 ? "up" : value < 0 ? "down" : "unchanged";

  return (
    <span
      className={cn(
        // `relative` is load-bearing: the screen-reader span below is
        // `position: absolute` (that is how `sr-only` works), so without a
        // positioned ancestor its containing block is <body>. Inside a
        // horizontally scrolled table it would then be laid out at the cell's
        // absolute x, escape the scroll container's clip, and make the whole
        // PAGE scroll sideways.
        "relative num inline-flex items-center gap-1 font-medium",
        DELTA_SIZE[size],
        pnlColor(value),
        className,
      )}
    >
      {hideArrow ? null : <Arrow aria-hidden className="size-3.5 shrink-0" />}
      <span className="sr-only">{direction}</span>
      {format !== "percent" ? <span>{formatSignedCurrency(value)}</span> : null}
      {format !== "currency" && percent !== undefined ? (
        <span className={cn(format === "both" && "text-[0.9em] opacity-80")}>
          {format === "both" ? `(${formatPercent(percent)})` : formatPercent(percent)}
        </span>
      ) : null}
    </span>
  );
}

export interface StatProps {
  label: ReactNode;
  /** Pre-formatted. Pass strings from `@/lib/format`, not raw numbers. */
  value: ReactNode;
  /** Rendered under the value — usually a `<Delta />`. */
  delta?: ReactNode;
  /** Glossary term key; adds the dotted-underline explainer to the label. */
  explain?: string;
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  /**
   * Classes for the value node itself. This is where a colour override goes —
   * `className` lands on the wrapper, and the value carries `text-text` on its
   * own element, so an inherited colour can never reach it.
   *
   * `<Stat valueClassName={pnlColor(pnl)} …>`
   */
  valueClassName?: string;
  className?: string;
}

const VALUE_SIZE = {
  sm: "text-lg",
  md: "text-2xl",
  lg: "text-3xl",
} as const;

/** Label, then value, then delta — the unit every number in the app is served in. */
export function Stat({
  label,
  value,
  delta,
  explain,
  size = "md",
  loading = false,
  valueClassName,
  className,
}: StatProps) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="label flex items-center gap-1">
        {explain ? <Explain term={explain}>{label}</Explain> : label}
      </div>
      {loading ? (
        <Skeleton className={cn("mt-1.5", size === "lg" ? "h-9 w-40" : "h-7 w-28")} />
      ) : (
        <div
          className={cn(
            "num mt-1 font-medium tracking-tight text-text",
            VALUE_SIZE[size],
            // Last, so twMerge lets a caller's text colour beat `text-text`.
            valueClassName,
          )}
        >
          {value}
        </div>
      )}
      {delta && !loading ? <div className="mt-0.5">{delta}</div> : null}
    </div>
  );
}

export interface StatTileProps extends StatProps {
  /** Small mark or sparkline pinned to the tile's top-right. */
  aside?: ReactNode;
}

/** A `Stat` in its own bordered cell, for the tile rows across the top of a page. */
export function StatTile({ aside, className, ...stat }: StatTileProps) {
  return (
    <div
      className={cn(
        "relative rounded-lg border border-border bg-surface p-4 seam",
        className,
      )}
    >
      {aside ? <div className="absolute right-3 top-3">{aside}</div> : null}
      <Stat {...stat} />
    </div>
  );
}

/** Even grid for a row of tiles. Defaults to four across on desktop. */
export function StatGrid({
  columns = 4,
  className,
  children,
}: {
  columns?: 2 | 3 | 4 | 5;
  className?: string;
  children: ReactNode;
}) {
  const cols = {
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-2 lg:grid-cols-3",
    4: "sm:grid-cols-2 lg:grid-cols-4",
    5: "sm:grid-cols-2 lg:grid-cols-5",
  }[columns];
  return <div className={cn("grid grid-cols-1 gap-3", cols, className)}>{children}</div>;
}
