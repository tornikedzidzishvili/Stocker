"use client";

import { useId, useMemo } from "react";
import { cn } from "@/lib/format";

export interface SparklineProps {
  /** Chronological values. Fewer than two points renders nothing. */
  data: readonly number[];
  width?: number;
  height?: number;
  /**
   * "trend" colours the line green or red by the move across the window —
   * the reserved hues, used for their reserved meaning. "accent" is for
   * anything that is not a gain or a loss.
   */
  tone?: "trend" | "accent" | "muted";
  /** Wash under the line. Off by default; charts stay thin. */
  fill?: boolean;
  /** Dotted line at the opening value, so the direction is readable. */
  baseline?: boolean;
  /** Describes the series for screen readers. Required — this is data. */
  ariaLabel: string;
  className?: string;
}

/**
 * A 60px-wide opinion, not a chart: no axes, no ticks, no hover. Use it inside
 * table rows and stat tiles. Anything a reader might want to inspect belongs in
 * a real chart.
 */
export function Sparkline({
  data,
  width = 72,
  height = 24,
  tone = "trend",
  fill = false,
  baseline = false,
  ariaLabel,
  className,
}: SparklineProps) {
  const gradientId = useId();

  const geometry = useMemo(() => {
    const points = data.filter((value) => Number.isFinite(value));
    if (points.length < 2) return null;

    const min = Math.min(...points);
    const max = Math.max(...points);
    const span = max - min || 1;
    const stepX = width / (points.length - 1);
    const pad = 2;
    const usable = height - pad * 2;

    const coords = points.map((value, index) => {
      const x = index * stepX;
      const y = pad + usable - ((value - min) / span) * usable;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    });

    const first = points[0];
    const last = points[points.length - 1];
    const baseY = pad + usable - ((first - min) / span) * usable;

    return {
      line: coords.join(" "),
      area: `${coords.join(" ")} ${width},${height} 0,${height}`,
      rising: last >= first,
      baseY,
    };
  }, [data, width, height]);

  if (!geometry) {
    return (
      <div
        aria-hidden
        className={cn("rounded-xs bg-subtle", className)}
        style={{ width, height }}
      />
    );
  }

  const stroke =
    tone === "accent"
      ? "var(--color-accent)"
      : tone === "muted"
        ? "var(--color-faint)"
        : geometry.rising
          ? "var(--color-gain)"
          : "var(--color-loss)";

  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      preserveAspectRatio="none"
      className={cn("overflow-visible", className)}
    >
      {fill ? (
        <>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points={geometry.area} fill={`url(#${gradientId})`} />
        </>
      ) : null}
      {baseline ? (
        <line
          x1="0"
          x2={width}
          y1={geometry.baseY}
          y2={geometry.baseY}
          stroke="var(--color-axis)"
          strokeWidth="1"
          strokeDasharray="2 3"
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
      <polyline
        points={geometry.line}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
