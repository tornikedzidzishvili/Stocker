"use client";

import { CHART_DIVERGING } from "@/components/ui";
import { cn } from "@/lib/format";

export interface PnlBarProps {
  value: number;
  /** Largest absolute value in the set — the bar's full width. */
  max: number;
  className?: string;
}

/**
 * A signed bar growing left or right from a zero line. Diverging is the one
 * place the reserved gain/loss hues belong in a chart, because the polarity
 * being encoded IS profit and loss.
 */
export function PnlBar({ value, max, className }: PnlBarProps) {
  const span = max > 0 ? Math.min(Math.abs(value) / max, 1) : 0;
  const width = `${(span * 50).toFixed(2)}%`;
  const positive = value > 0;

  return (
    <div className={cn("relative h-3 w-full min-w-24", className)} aria-hidden>
      <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border" />
      {value === 0 ? null : (
        <span
          className={cn(
            "absolute inset-y-0.5 rounded-xs",
            positive ? "left-1/2 origin-left" : "right-1/2 origin-right",
          )}
          style={{
            width,
            backgroundColor: positive ? CHART_DIVERGING.positive : CHART_DIVERGING.negative,
          }}
        />
      )}
    </div>
  );
}
