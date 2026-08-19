"use client";

import type { ReactNode } from "react";
import { cn, pnlColor } from "@/lib/format";
import { Define } from "./Define";

export interface MetricProps {
  label: string;
  /** Glossary key, when the term is seeded in `terms.ts`. */
  explain?: string;
  /** Inline definition, for a metric the glossary does not carry. */
  define?: { title: string; body: string };
  /**
   * `null` means "not computable yet" — a brand-new account genuinely has no
   * Sharpe ratio. Never coerce it to zero; say what would fill it instead.
   */
  value: number | null;
  format: (value: number) => string;
  /** What the user needs before this metric can exist. Shown when value is null. */
  pending: string;
  /** Colour the value green/red by its sign. */
  signed?: boolean;
  /**
   * Let a non-finite value through to `format`. Profit factor is legitimately
   * Infinity when nothing has lost money yet, and that is worth showing.
   */
  allowNonFinite?: boolean;
  /** A short caption under a real value, e.g. "3 of 8 trades". */
  note?: ReactNode;
  className?: string;
}

/**
 * One analytics number. The interesting case is the empty one: on a fresh
 * account most of these are legitimately null, so the tile explains what will
 * fill it rather than printing a meaningless zero.
 */
export function Metric({
  label,
  explain,
  define,
  value,
  format,
  pending,
  signed = false,
  allowNonFinite = false,
  note,
  className,
}: MetricProps) {
  const missing = value === null || (!allowNonFinite && !Number.isFinite(value));

  return (
    <div className={cn("min-w-0 border-b border-r border-border bg-surface px-4 py-3", className)}>
      <div className="label flex items-center gap-1">
        <Define term={explain} title={define?.title} body={define?.body}>
          {label}
        </Define>
      </div>
      {missing ? (
        <>
          <div className="num mt-1 text-lg font-medium text-faint">--</div>
          <p className="mt-0.5 text-xs leading-snug text-muted">{pending}</p>
        </>
      ) : (
        <>
          <div
            className={cn(
              "num mt-1 text-lg font-medium tracking-tight",
              signed ? pnlColor(value as number) : "text-text",
            )}
          >
            {format(value as number)}
          </div>
          {note ? <p className="mt-0.5 text-xs leading-snug text-muted">{note}</p> : null}
        </>
      )}
    </div>
  );
}

/** A hairline grid of metrics — the shape both analytics metric panels use. */
export function MetricGrid({
  columns = 4,
  className,
  children,
}: {
  columns?: 2 | 3 | 4;
  className?: string;
  children: ReactNode;
}) {
  const cols = {
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-2 lg:grid-cols-3",
    4: "sm:grid-cols-2 lg:grid-cols-4",
  }[columns];

  // Each cell draws its own right and bottom rule; the negative margins tuck
  // the outermost ones under the panel's own border, so a half-empty last row
  // never leaves a bare strip of grid background showing.
  return (
    <div className={cn("-mb-px -mr-px grid grid-cols-1", cols, className)}>
      {children}
    </div>
  );
}
