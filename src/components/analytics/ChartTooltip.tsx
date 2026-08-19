"use client";

import type { ReactNode } from "react";

export interface TooltipRow {
  key: string;
  name: string;
  /** Already formatted — the tooltip never formats numbers itself. */
  value: string;
  color: string;
}

/**
 * The one tooltip shape every analytics chart uses: the heading names the
 * position on the x-axis, then one row per series with a short line-key in the
 * series colour. The value is the strong element — the reader already knows
 * which series they are looking at and wants the number.
 */
export function ChartTooltipCard({
  heading,
  rows,
  footer,
}: {
  heading: ReactNode;
  rows: readonly TooltipRow[];
  footer?: ReactNode;
}) {
  return (
    <div className="pointer-events-none rounded-md border border-border-strong bg-surface-raised px-3 py-2 shadow-overlay">
      <p className="text-2xs uppercase tracking-[0.08em] text-muted">{heading}</p>
      <div className="mt-1.5 space-y-1">
        {rows.map((row) => (
          <div key={row.key} className="flex items-center gap-2">
            <span
              aria-hidden
              className="h-0.5 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: row.color }}
            />
            <span className="min-w-0 flex-1 truncate text-xs text-muted">{row.name}</span>
            <span className="num text-xs font-medium text-text">{row.value}</span>
          </div>
        ))}
      </div>
      {footer ? <div className="mt-1.5 text-2xs text-muted">{footer}</div> : null}
    </div>
  );
}

/** The legend that sits above a chart. Present whenever there are two series. */
export function ChartLegend({
  items,
  className,
}: {
  items: ReadonlyArray<{ label: string; color: string; value?: string; dashed?: boolean }>;
  className?: string;
}) {
  return (
    <ul className={className}>
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2">
          <span
            aria-hidden
            className="h-0.5 w-4 shrink-0 rounded-full"
            style={
              item.dashed
                ? { backgroundImage: `repeating-linear-gradient(90deg, ${item.color} 0 4px, transparent 4px 7px)` }
                : { backgroundColor: item.color }
            }
          />
          <span className="text-xs text-muted">{item.label}</span>
          {item.value ? <span className="num text-xs font-medium text-text">{item.value}</span> : null}
        </li>
      ))}
    </ul>
  );
}
