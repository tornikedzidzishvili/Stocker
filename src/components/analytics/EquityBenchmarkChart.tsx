"use client";

import { useMemo } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from "recharts";
import { CHART_CHROME, CHART_OTHER, seriesColor } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { ChartLegend, ChartTooltipCard } from "./ChartTooltip";

/** The portfolio is the subject; the benchmark is context, so it stays mute. */
const PORTFOLIO_COLOR = seriesColor(0);
const BENCHMARK_COLOR = CHART_OTHER;

export interface EquityBenchmarkChartProps {
  /** Both series indexed to 100 at the account's first day. */
  series: ReadonlyArray<{ date: string; portfolio: number; benchmark: number }>;
  benchmarkSymbol: string;
  height?: number;
}

function shortDate(iso: string): string {
  const parsed = new Date(`${iso}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? iso
    : parsed.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function indexed(value: number): string {
  return value.toFixed(1);
}

/**
 * "Am I beating just buying the index?" — the single most useful chart in the
 * app. Both lines start at 100 so they share one axis; a second y-axis would
 * invent a relationship that is not in the data.
 */
export function EquityBenchmarkChart({
  series,
  benchmarkSymbol,
  height = 300,
}: EquityBenchmarkChartProps) {
  const data = useMemo(() => series.map((point) => ({ ...point })), [series]);
  const last = data[data.length - 1];

  const Tip = ({ active, payload, label }: TooltipProps<number, string>) => {
    if (!active || !payload?.length) return null;
    const point = payload[0]?.payload as { portfolio: number; benchmark: number } | undefined;
    if (!point) return null;
    return (
      <ChartTooltipCard
        heading={typeof label === "string" ? formatDate(label) : ""}
        rows={[
          { key: "p", name: "Your portfolio", value: indexed(point.portfolio), color: PORTFOLIO_COLOR },
          { key: "b", name: benchmarkSymbol, value: indexed(point.benchmark), color: BENCHMARK_COLOR },
        ]}
        footer="Indexed to 100 on your first day."
      />
    );
  };

  return (
    <div>
      <ChartLegend
        className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1"
        items={[
          {
            label: "Your portfolio",
            color: PORTFOLIO_COLOR,
            value: last ? indexed(last.portfolio) : undefined,
          },
          {
            label: `${benchmarkSymbol} (buy and hold)`,
            color: BENCHMARK_COLOR,
            value: last ? indexed(last.benchmark) : undefined,
          },
        ]}
      />
      {/* The container includes the x-axis band, so the axis labels never get
          cropped into a nested scrollbar. */}
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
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
              width={44}
              domain={["auto", "auto"]}
              tickFormatter={(value: number) => value.toFixed(0)}
            />
            <ReferenceLine y={100} stroke={CHART_CHROME.axis} strokeWidth={1} />
            <RechartsTooltip
              content={Tip}
              cursor={{ stroke: CHART_CHROME.crosshair, strokeWidth: 1 }}
            />
            <Line
              type="monotone"
              dataKey="benchmark"
              name={benchmarkSymbol}
              stroke={BENCHMARK_COLOR}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: CHART_CHROME.surface }}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="portfolio"
              name="Your portfolio"
              stroke={PORTFOLIO_COLOR}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: CHART_CHROME.surface }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
