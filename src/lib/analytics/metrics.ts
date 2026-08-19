/**
 * Pure statistics over the equity curve and closed trades. Every function
 * guards against tiny samples — a brand-new account should render `null`s
 * and zeros, never `NaN` or a divide-by-zero blowup.
 */

import { getDb } from "@/lib/db";
import type {
  AllocationSlice,
  BenchmarkComparison,
  Candle,
  CandleRange,
  EquityPoint,
  Position,
  PerformanceMetrics,
  Trade,
  TradingStats,
} from "@/lib/types";
import { getCandles } from "@/lib/market";
import { roundCents } from "@/lib/engine/pricing";

/** 4% annual, matched to `settings`-free convention used across the app. */
const RISK_FREE_RATE_ANNUAL = 0.04;
const TRADING_DAYS_PER_YEAR = 252;

interface EquitySnapshotRow {
  date: string;
  equity: number;
  cash: number;
  positions_value: number;
  invested: number;
}

export function getEquityCurve(): EquityPoint[] {
  const rows = getDb().prepare("SELECT * FROM equity_snapshots ORDER BY date ASC").all() as unknown as EquitySnapshotRow[];
  return rows.map((r) => ({
    date: r.date,
    equity: r.equity,
    cash: r.cash,
    positionsValue: r.positions_value,
    invested: r.invested,
  }));
}

function dailyReturns(curve: EquityPoint[]): number[] {
  const returns: number[] = [];
  for (let i = 1; i < curve.length; i++) {
    const prev = curve[i - 1].equity;
    if (prev > 0) returns.push((curve[i].equity - prev) / prev);
  }
  return returns;
}

function mean(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length;
}

function stdDev(values: number[], avg: number): number {
  if (values.length < 2) return 0;
  const variance = values.reduce((sum, v) => sum + (v - avg) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export function computePerformanceMetrics(curve: EquityPoint[], startingCapital: number): PerformanceMetrics {
  if (curve.length === 0 || startingCapital <= 0) {
    return {
      totalReturnPercent: 0,
      cagr: null,
      volatility: null,
      sharpeRatio: null,
      sortinoRatio: null,
      maxDrawdown: 0,
      currentDrawdown: 0,
      bestDayPercent: null,
      worstDayPercent: null,
    };
  }

  const first = curve[0];
  const last = curve[curve.length - 1];
  const totalReturnPercent = roundCents(((last.equity - startingCapital) / startingCapital) * 100);

  const spanDays = Math.max(1, (Date.parse(last.date) - Date.parse(first.date)) / (24 * 60 * 60 * 1000));
  const cagr =
    spanDays >= 30 && first.equity > 0
      ? roundCents((Math.pow(last.equity / first.equity, 365 / spanDays) - 1) * 100)
      : null;

  const returns = dailyReturns(curve);
  const avgDailyReturn = mean(returns);
  const dailyStdDev = stdDev(returns, avgDailyReturn);
  const volatility = returns.length >= 2 ? roundCents(dailyStdDev * Math.sqrt(TRADING_DAYS_PER_YEAR) * 100) : null;

  const annualizedReturn = avgDailyReturn * TRADING_DAYS_PER_YEAR;
  const annualizedVol = dailyStdDev * Math.sqrt(TRADING_DAYS_PER_YEAR);
  const sharpeRatio =
    returns.length >= 2 && annualizedVol > 0 ? roundCents((annualizedReturn - RISK_FREE_RATE_ANNUAL) / annualizedVol) : null;

  const downside = returns.filter((r) => r < 0);
  const downsideDev = downside.length > 0 ? Math.sqrt(mean(downside.map((r) => r ** 2))) * Math.sqrt(TRADING_DAYS_PER_YEAR) : 0;
  const sortinoRatio =
    returns.length >= 2 && downsideDev > 0 ? roundCents((annualizedReturn - RISK_FREE_RATE_ANNUAL) / downsideDev) : null;

  let peak = curve[0].equity;
  let maxDrawdown = 0;
  for (const point of curve) {
    if (point.equity > peak) peak = point.equity;
    if (peak > 0) maxDrawdown = Math.max(maxDrawdown, ((peak - point.equity) / peak) * 100);
  }
  const currentDrawdown = peak > 0 ? Math.max(0, ((peak - last.equity) / peak) * 100) : 0;

  return {
    totalReturnPercent,
    cagr,
    volatility,
    sharpeRatio,
    sortinoRatio,
    maxDrawdown: roundCents(maxDrawdown),
    currentDrawdown: roundCents(currentDrawdown),
    bestDayPercent: returns.length > 0 ? roundCents(Math.max(...returns) * 100) : null,
    worstDayPercent: returns.length > 0 ? roundCents(Math.min(...returns) * 100) : null,
  };
}

export function computeTradingStats(trades: Trade[], totalFeesPaid: number): TradingStats {
  const totalTrades = trades.length;
  if (totalTrades === 0) {
    return {
      totalTrades: 0,
      winningTrades: 0,
      losingTrades: 0,
      winRate: 0,
      averageWin: 0,
      averageLoss: 0,
      profitFactor: 0,
      expectancy: 0,
      largestWin: 0,
      largestLoss: 0,
      averageHoldingHours: 0,
      totalFeesPaid,
      longestWinStreak: 0,
      longestLossStreak: 0,
    };
  }

  const wins = trades.filter((t) => t.realizedPnl > 0);
  const losses = trades.filter((t) => t.realizedPnl < 0);
  const winningTrades = wins.length;
  const losingTrades = losses.length;
  const winRate = roundCents((winningTrades / totalTrades) * 100);

  const grossProfit = wins.reduce((sum, t) => sum + t.realizedPnl, 0);
  const grossLoss = Math.abs(losses.reduce((sum, t) => sum + t.realizedPnl, 0));
  const averageWin = winningTrades > 0 ? roundCents(grossProfit / winningTrades) : 0;
  const averageLoss = losingTrades > 0 ? roundCents(grossLoss / losingTrades) : 0;
  const profitFactor = grossLoss === 0 ? (grossProfit > 0 ? Infinity : 0) : roundCents(grossProfit / grossLoss);

  const winRateFraction = winningTrades / totalTrades;
  const lossRateFraction = losingTrades / totalTrades;
  const expectancy = roundCents(averageWin * winRateFraction - averageLoss * lossRateFraction);

  // Ordered by exit time (ascending) so streaks read chronologically.
  const chronological = [...trades].sort((a, b) => a.exitAt - b.exitAt);
  let longestWinStreak = 0;
  let longestLossStreak = 0;
  let currentWinStreak = 0;
  let currentLossStreak = 0;
  for (const t of chronological) {
    if (t.realizedPnl > 0) {
      currentWinStreak++;
      currentLossStreak = 0;
    } else if (t.realizedPnl < 0) {
      currentLossStreak++;
      currentWinStreak = 0;
    } else {
      currentWinStreak = 0;
      currentLossStreak = 0;
    }
    longestWinStreak = Math.max(longestWinStreak, currentWinStreak);
    longestLossStreak = Math.max(longestLossStreak, currentLossStreak);
  }

  return {
    totalTrades,
    winningTrades,
    losingTrades,
    winRate,
    averageWin,
    averageLoss,
    profitFactor,
    expectancy,
    largestWin: wins.length > 0 ? roundCents(Math.max(...wins.map((t) => t.realizedPnl))) : 0,
    largestLoss: losses.length > 0 ? roundCents(Math.min(...losses.map((t) => t.realizedPnl))) : 0,
    averageHoldingHours: roundCents(mean(trades.map((t) => t.holdingPeriodHours))),
    totalFeesPaid,
    longestWinStreak,
    longestLossStreak,
  };
}

export function computeAllocations(positions: Position[]): {
  bySymbol: AllocationSlice[];
  byAssetClass: AllocationSlice[];
} {
  const totalValue = positions.reduce((sum, p) => sum + p.marketValue, 0);
  const bySymbol = positions
    .map((p) => ({
      label: p.symbol,
      value: p.marketValue,
      percent: totalValue > 0 ? roundCents((p.marketValue / totalValue) * 100) : 0,
    }))
    .sort((a, b) => b.value - a.value);

  const byClass = new Map<string, number>();
  for (const p of positions) byClass.set(p.assetClass, (byClass.get(p.assetClass) ?? 0) + p.marketValue);
  const byAssetClass = Array.from(byClass.entries()).map(([label, value]) => ({
    label,
    value,
    percent: totalValue > 0 ? roundCents((value / totalValue) * 100) : 0,
  }));

  return { bySymbol, byAssetClass };
}

export function computeSymbolPerformance(
  positions: Position[],
  trades: Trade[],
): Array<{ symbol: string; name: string; realizedPnl: number; unrealizedPnl: number; totalPnl: number; trades: number }> {
  const bySymbol = new Map<
    string,
    { symbol: string; name: string; realizedPnl: number; unrealizedPnl: number; trades: number }
  >();

  for (const p of positions) {
    bySymbol.set(p.symbol, { symbol: p.symbol, name: p.name, realizedPnl: 0, unrealizedPnl: p.unrealizedPnl, trades: 0 });
  }
  for (const t of trades) {
    const existing = bySymbol.get(t.symbol) ?? { symbol: t.symbol, name: t.symbol, realizedPnl: 0, unrealizedPnl: 0, trades: 0 };
    existing.realizedPnl = roundCents(existing.realizedPnl + t.realizedPnl);
    existing.trades += 1;
    bySymbol.set(t.symbol, existing);
  }

  return Array.from(bySymbol.values())
    .map((s) => ({ ...s, totalPnl: roundCents(s.realizedPnl + s.unrealizedPnl) }))
    .sort((a, b) => b.totalPnl - a.totalPnl);
}

/** Maps an account age to the shortest candle range that still covers it. */
function rangeForSpan(days: number): CandleRange {
  if (days <= 5) return "5D";
  if (days <= 30) return "1M";
  if (days <= 90) return "3M";
  if (days <= 180) return "6M";
  if (days <= 365) return "1Y";
  return "5Y";
}

/**
 * Pure normalization/alignment step, split out from `computeBenchmark` so
 * it's testable with known candle fixtures instead of live network data —
 * see `scripts/test-analytics.mjs`. Normalizes both series to 100 at the
 * account's first snapshot so the two are directly comparable ("alpha").
 * A trading-calendar gap (benchmark closed, e.g. a weekend) carries the
 * last known price forward rather than leaving a hole in the series.
 */
export function alignBenchmarkSeries(
  curve: EquityPoint[],
  candles: Candle[],
  benchmarkSymbol: string,
): BenchmarkComparison | null {
  if (curve.length === 0 || candles.length === 0) return null;

  // Candles carry epoch seconds; align to the same yyyy-mm-dd (America/New_York) keys as the equity curve.
  const dateFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
  const benchmarkByDate = new Map<string, number>();
  for (const c of candles) benchmarkByDate.set(dateFormatter.format(new Date(c.time * 1000)), c.close);

  const sortedDates = Array.from(benchmarkByDate.keys()).sort();
  const basePrice = benchmarkByDate.get(sortedDates[0]);
  if (!basePrice) return null;

  let lastKnown = basePrice;
  const series = curve.map((point) => {
    const price = benchmarkByDate.get(point.date);
    if (price != null) lastKnown = price;
    return {
      date: point.date,
      portfolio: roundCents((point.equity / curve[0].equity) * 100),
      benchmark: roundCents((lastKnown / basePrice) * 100),
    };
  });

  const portfolioReturnPercent = series.length > 0 ? roundCents(series[series.length - 1].portfolio - 100) : 0;
  const benchmarkReturnPercent = series.length > 0 ? roundCents(series[series.length - 1].benchmark - 100) : 0;

  return {
    symbol: benchmarkSymbol,
    name: benchmarkSymbol,
    portfolioReturnPercent,
    benchmarkReturnPercent,
    alphaPercent: roundCents(portfolioReturnPercent - benchmarkReturnPercent),
    series,
  };
}

/**
 * Fetches the benchmark's candles and delegates to `alignBenchmarkSeries`.
 * Returns `null` rather than throwing if the benchmark can't be fetched —
 * a missing SPY comparison shouldn't take the rest of analytics down with it.
 */
export async function computeBenchmark(
  curve: EquityPoint[],
  benchmarkSymbol: string,
  accountCreatedAt: number,
): Promise<BenchmarkComparison | null> {
  if (curve.length === 0) return null;

  const spanDays = Math.max(1, (Date.now() - accountCreatedAt) / (24 * 60 * 60 * 1000));
  let candles: Candle[];
  try {
    candles = await getCandles(benchmarkSymbol, rangeForSpan(spanDays), "1d");
  } catch {
    return null;
  }
  return alignBenchmarkSeries(curve, candles, benchmarkSymbol);
}
