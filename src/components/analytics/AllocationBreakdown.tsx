"use client";

import { useMemo } from "react";
import { CHART_OTHER, seriesColor } from "@/components/ui";
import { cn, formatCurrency } from "@/lib/format";
import type { AllocationSlice } from "@/lib/types";

/** Past the sixth slot the palette stops; the tail folds into one mute bucket. */
const MAX_SLOTS = 6;

export interface AllocationBreakdownProps {
  slices: readonly AllocationSlice[];
  /** Stable label → colour map, so a changing slice count never repaints. */
  scale?: Map<string, string>;
  /** Screen-reader description of what is being split. */
  caption: string;
  className?: string;
}

/**
 * Part-to-whole as a single stacked bar plus a legend that doubles as the
 * table: every slice's dollar value and percent is readable without hovering
 * anything. Colour follows the label, not its rank in the current sort.
 */
export function AllocationBreakdown({
  slices,
  scale,
  caption,
  className,
}: AllocationBreakdownProps) {
  const rows = useMemo(() => {
    const sorted = [...slices].sort((a, b) => b.percent - a.percent);
    const head = sorted.slice(0, MAX_SLOTS);
    const tail = sorted.slice(MAX_SLOTS);

    const resolved = head.map((slice, index) => ({
      ...slice,
      color: scale?.get(slice.label) ?? seriesColor(index),
    }));

    if (tail.length > 0) {
      resolved.push({
        label: `Other (${tail.length})`,
        value: tail.reduce((sum, slice) => sum + slice.value, 0),
        percent: tail.reduce((sum, slice) => sum + slice.percent, 0),
        color: CHART_OTHER,
      });
    }
    return resolved;
  }, [slices, scale]);

  if (rows.length === 0) return null;

  return (
    <div className={className}>
      {/* 2px gaps in the surface colour do the separating — no strokes on the
          segments themselves. */}
      <div aria-hidden className="flex h-3 w-full gap-0.5 overflow-hidden">
        {rows.map((row, index) => (
          <span
            key={row.label}
            className={cn(
              "block h-full min-w-[2px]",
              index === 0 && "rounded-l-full",
              index === rows.length - 1 && "rounded-r-full",
            )}
            style={{ flexGrow: Math.max(row.percent, 0.5), backgroundColor: row.color }}
          />
        ))}
      </div>

      <ul className="mt-3 space-y-1.5" aria-label={caption}>
        {rows.map((row) => (
          <li key={row.label} className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-xs"
              style={{ backgroundColor: row.color }}
            />
            <span className="num min-w-0 flex-1 truncate text-sm text-text">{row.label}</span>
            <span className="num text-xs text-muted">{formatCurrency(row.value)}</span>
            <span className="num w-12 text-right text-sm font-medium text-text">
              {row.percent.toFixed(1)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
