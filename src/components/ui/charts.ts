/**
 * Chart colour contract. Every Recharts or lightweight-charts surface in the
 * app reads its colours from here so the whole product looks like one system.
 *
 * The rules these values encode:
 *
 * 1. Green and red are RESERVED for gain and loss. `CHART_SERIES` therefore
 *    contains neither hue — an allocation slice can never be misread as "this
 *    position is up".
 * 2. Assign `CHART_SERIES` in slot order and never cycle it. A seventh
 *    category folds into `CHART_OTHER`, or the chart becomes small multiples.
 *    The order was validated for colour-vision separation against the dark
 *    chart surface; reordering it breaks that guarantee.
 * 3. Colour follows the entity, not its rank. Build a symbol → colour map once
 *    and keep it stable when a filter changes the series count.
 * 4. Never a second y-axis. Two measures of different scale are two charts.
 */

export const CHART_SERIES = [
  "var(--color-chart-1)", // periwinkle
  "var(--color-chart-2)", // orchid
  "var(--color-chart-3)", // bronze
  "var(--color-chart-4)", // azure
  "var(--color-chart-5)", // violet
  "var(--color-chart-6)", // cyan
] as const;

export const CHART_OTHER = "var(--color-chart-other)";

/** Single-hue ramp for magnitude (heatmaps, intensity). Light to dark. */
export const CHART_SEQUENTIAL = [
  "var(--color-seq-1)",
  "var(--color-seq-2)",
  "var(--color-seq-3)",
  "var(--color-seq-4)",
  "var(--color-seq-5)",
  "var(--color-seq-6)",
  "var(--color-seq-7)",
] as const;

/**
 * Diverging scale for anything signed. Here the poles ARE the reserved hues,
 * because the polarity being encoded is exactly gain and loss.
 */
export const CHART_DIVERGING = {
  negative: "var(--color-loss)",
  neutral: "var(--color-border-strong)",
  positive: "var(--color-gain)",
} as const;

/** Grid, axes and ink. Chrome stays recessive; the data is the bright thing. */
export const CHART_CHROME = {
  surface: "var(--color-surface)",
  grid: "var(--color-grid)",
  axis: "var(--color-axis)",
  tick: "var(--color-muted)",
  label: "var(--color-text)",
  crosshair: "var(--color-accent)",
  tooltipBg: "var(--color-surface-raised)",
  tooltipBorder: "var(--color-border-strong)",
} as const;

/** Candlestick colours for lightweight-charts. Reserved hues, reserved meaning. */
export const CANDLE_COLORS = {
  up: "var(--color-gain)",
  down: "var(--color-loss)",
  /** Volume bars sit behind price, so they are washed back hard. */
  volumeUp: "rgba(62, 207, 142, 0.28)",
  volumeDown: "rgba(244, 99, 109, 0.28)",
} as const;

/**
 * Colour for slot `index`, folding to the "Other" grey past the palette. Pass
 * the entity's stable position, never its rank in the current sort.
 */
export function seriesColor(index: number): string {
  return CHART_SERIES[index] ?? CHART_OTHER;
}

/**
 * Freeze a colour per label so a filter that removes series does not repaint
 * the survivors. Build it once from the full, unfiltered label list.
 */
export function buildSeriesScale(labels: readonly string[]): Map<string, string> {
  const scale = new Map<string, string>();
  labels.forEach((label, index) => scale.set(label, seriesColor(index)));
  return scale;
}

/**
 * `lightweight-charts` needs real colour values, not `var(...)`. Resolve a
 * token against the document — call it inside an effect, after mount.
 */
export function resolveToken(token: string): string {
  if (typeof window === "undefined") return "#000000";
  const name = token.startsWith("var(") ? token.slice(4, -1).trim() : token;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || token;
}
