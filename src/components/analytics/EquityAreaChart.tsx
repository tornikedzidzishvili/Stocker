"use client";

import { useId } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from "recharts";
import { CHART_CHROME } from "@/components/ui";
import { formatCurrency, formatDate } from "@/lib/format";
import type { EquityPoint } from "@/lib/types";
import { ChartTooltipCard } from "./ChartTooltip";

const EQUITY_COLOR = "var(--color-accent)";

export interface EquityAreaChartProps {
  points: readonly EquityPoint[];
  /** Hairline at the money you started with — the break-even line. */
  startingCapital?: number;
  height?: number;
}

function shortDate(iso: string): string {
  const parsed = new Date(`${iso}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? iso
    : parsed.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/**
 * The account's own equity over time. One series, so no legend — the panel
 * title already says what is plotted.
 */
export function EquityAreaChart({ points, startingCapital, height = 240 }: EquityAreaChartProps) {
  const gradientId = useId().replace(/:/g, "");

  const Tip = ({ active, payload, label }: TooltipProps<number, string>) => {
    if (!active || !payload?.length) return null;
    const point = payload[0]?.payload as EquityPoint | undefined;
    if (!point) return null;
    return (
      <ChartTooltipCard
        heading={typeof label === "string" ? formatDate(label) : ""}
        rows={[
          { key: "equity", name: "Total equity", value: formatCurrency(point.equity), color: EQUITY_COLOR },
        ]}
        footer={`${formatCurrency(point.cash)} cash · ${formatCurrency(point.positionsValue)} in positions`}
      />
    );
  };

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points as EquityPoint[]} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={EQUITY_COLOR} stopOpacity={0.18} />
              <stop offset="100%" stopColor={EQUITY_COLOR} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={CHART_CHROME.grid} strokeWidth={1} vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={shortDate}
            stroke={CHART_CHROME.axis}
            tick={{ fill: CHART_CHROME.tick, fontSize: 11 }}
            tickLine={false}
            minTickGap={28}
          />
          <YAxis
            stroke={CHART_CHROME.axis}
            tick={{ fill: CHART_CHROME.tick, fontSize: 11 }}
            tickLine={false}
            width={64}
            domain={["auto", "auto"]}
            tickFormatter={(value: number) => `$${Math.round(value).toLocaleString("en-US")}`}
          />
          {startingCapital !== undefined ? (
            <ReferenceLine y={startingCapital} stroke={CHART_CHROME.axis} strokeWidth={1} />
          ) : null}
          <RechartsTooltip
            content={Tip}
            cursor={{ stroke: CHART_CHROME.crosshair, strokeWidth: 1 }}
          />
          <Area
            type="monotone"
            dataKey="equity"
            stroke={EQUITY_COLOR}
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            activeDot={{ r: 4, strokeWidth: 2, stroke: CHART_CHROME.surface }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
