"use client";

/**
 * The research chart: candles plus a volume histogram, drawn by
 * `lightweight-charts` v5.
 *
 * Two things about this library shape the code below. It cannot read CSS
 * custom properties, so every colour is resolved to a real value after mount
 * and re-resolved whenever `<html data-theme>` flips. And it owns its own
 * canvas, so the chart is created once and then fed — never re-created when
 * data or theme changes, which would drop the user's zoom.
 */

import { useEffect, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineStyle,
  createChart,
  type CandlestickData,
  type HistogramData,
  type IChartApi,
  type ISeriesApi,
  type MouseEventParams,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { CANDLE_COLORS, CHART_CHROME, resolveToken } from "@/components/ui";
import { cn, formatCompact, formatCurrency } from "@/lib/format";
import type { Candle } from "@/lib/types";

export interface PriceChartProps {
  candles: readonly Candle[];
  /** Height of the chart well in pixels. Width always follows the container. */
  height?: number;
  /** Screen-reader description — this is data, so it is required. */
  ariaLabel: string;
  className?: string;
}

interface ChartTheme {
  text: string;
  grid: string;
  axis: string;
  crosshair: string;
  up: string;
  down: string;
  volumeUp: string;
  volumeDown: string;
  fontFamily: string;
}

function readTheme(): ChartTheme {
  return {
    text: resolveToken(CHART_CHROME.tick),
    grid: resolveToken(CHART_CHROME.grid),
    axis: resolveToken(CHART_CHROME.axis),
    crosshair: resolveToken(CHART_CHROME.crosshair),
    up: resolveToken(CANDLE_COLORS.up),
    down: resolveToken(CANDLE_COLORS.down),
    volumeUp: resolveToken(CANDLE_COLORS.volumeUp),
    volumeDown: resolveToken(CANDLE_COLORS.volumeDown),
    fontFamily: resolveToken("--font-mono") || "monospace",
  };
}

/** Ascending, one bar per timestamp — the library rejects anything else. */
function normalise(candles: readonly Candle[]): Candle[] {
  const byTime = new Map<number, Candle>();
  for (const candle of candles) {
    if (!Number.isFinite(candle.time) || !Number.isFinite(candle.close)) continue;
    byTime.set(candle.time, candle);
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

export function PriceChart({ candles, height = 420, ariaLabel, className }: PriceChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const priceRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeRef = useRef<ISeriesApi<"Histogram"> | null>(null);

  // Bumped by the theme observer; every colour-dependent effect depends on it.
  const [themeVersion, setThemeVersion] = useState(0);
  const [hovered, setHovered] = useState<Candle | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const observer = new MutationObserver(() => setThemeVersion((v) => v + 1));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const theme = readTheme();
    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: theme.text,
        fontFamily: theme.fontFamily,
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: theme.grid },
        horzLines: { color: theme.grid },
      },
      rightPriceScale: { borderColor: theme.axis, scaleMargins: { top: 0.08, bottom: 0.26 } },
      timeScale: { borderColor: theme.axis, timeVisible: true, secondsVisible: false },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: theme.crosshair, width: 1, style: LineStyle.Dashed, labelBackgroundColor: theme.crosshair },
        horzLine: { color: theme.crosshair, width: 1, style: LineStyle.Dashed, labelBackgroundColor: theme.crosshair },
      },
      handleScale: { axisPressedMouseMove: { time: true, price: false } },
    });

    const price = chart.addSeries(CandlestickSeries, {
      upColor: theme.up,
      downColor: theme.down,
      borderUpColor: theme.up,
      borderDownColor: theme.down,
      wickUpColor: theme.up,
      wickDownColor: theme.down,
    });

    // An empty price-scale id makes this an overlay pinned to the bottom
    // quarter, so volume reads as context under price rather than a rival.
    const volume = chart.addSeries(HistogramSeries, {
      priceScaleId: "",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });

    const onCrosshair = (param: MouseEventParams<Time>) => {
      const bar = param.seriesData.get(price) as CandlestickData<Time> | undefined;
      if (!bar || typeof param.time !== "number") {
        setHovered(null);
        return;
      }
      const vol = param.seriesData.get(volume) as HistogramData<Time> | undefined;
      setHovered({
        time: param.time,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
        volume: vol?.value ?? 0,
      });
    };
    chart.subscribeCrosshairMove(onCrosshair);

    chartRef.current = chart;
    priceRef.current = price;
    volumeRef.current = volume;
    setReady(true);

    return () => {
      chart.unsubscribeCrosshairMove(onCrosshair);
      chart.remove();
      chartRef.current = null;
      priceRef.current = null;
      volumeRef.current = null;
      setReady(false);
    };
  }, []);

  // Re-theme in place. Cheaper than rebuilding, and it keeps the viewport.
  useEffect(() => {
    const chart = chartRef.current;
    const price = priceRef.current;
    if (!chart || !price) return;
    const theme = readTheme();
    chart.applyOptions({
      layout: { textColor: theme.text, fontFamily: theme.fontFamily },
      grid: { vertLines: { color: theme.grid }, horzLines: { color: theme.grid } },
      rightPriceScale: { borderColor: theme.axis },
      timeScale: { borderColor: theme.axis },
      crosshair: {
        vertLine: { color: theme.crosshair, labelBackgroundColor: theme.crosshair },
        horzLine: { color: theme.crosshair, labelBackgroundColor: theme.crosshair },
      },
    });
    price.applyOptions({
      upColor: theme.up,
      downColor: theme.down,
      borderUpColor: theme.up,
      borderDownColor: theme.down,
      wickUpColor: theme.up,
      wickDownColor: theme.down,
    });
  }, [themeVersion, ready]);

  useEffect(() => {
    const price = priceRef.current;
    const volume = volumeRef.current;
    const chart = chartRef.current;
    if (!price || !volume || !chart) return;

    const theme = readTheme();
    const bars = normalise(candles);

    price.setData(
      bars.map<CandlestickData<Time>>((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })),
    );
    volume.setData(
      bars.map<HistogramData<Time>>((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color: c.close >= c.open ? theme.volumeUp : theme.volumeDown,
      })),
    );
    chart.timeScale().fitContent();
    setHovered(null);
  }, [candles, themeVersion, ready]);

  const last = hovered;

  return (
    <div className={cn("relative", className)}>
      <div
        ref={containerRef}
        role="img"
        aria-label={ariaLabel}
        style={{ height }}
        className="w-full"
      />
      {last ? (
        <div className="pointer-events-none absolute left-3 top-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 rounded-md bg-surface-raised/90 px-2 py-1 text-2xs shadow-raised">
          <OhlcCell label="O" value={formatCurrency(last.open)} />
          <OhlcCell label="H" value={formatCurrency(last.high)} />
          <OhlcCell label="L" value={formatCurrency(last.low)} />
          <OhlcCell label="C" value={formatCurrency(last.close)} />
          <OhlcCell label="Vol" value={formatCompact(last.volume)} />
        </div>
      ) : null}
    </div>
  );
}

function OhlcCell({ label, value }: { label: string; value: string }) {
  return (
    <span className="whitespace-nowrap">
      <span className="text-faint">{label} </span>
      <span className="num text-text">{value}</span>
    </span>
  );
}
