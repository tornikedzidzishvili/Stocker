#!/usr/bin/env node
/**
 * Known-answer tests for the pure analytics math (`src/lib/analytics/**`) —
 * no server, no DB, no network. Imports the real `.ts` source directly via
 * `scripts/lib/alias-loader.mjs` (Node 24 strips types natively) and checks
 * exact hand-computed numbers, not just "returns a number".
 *
 * Usage: node --import ./scripts/lib/alias-loader.mjs scripts/test-analytics.mjs
 */

import {
  computePerformanceMetrics,
  computeTradingStats,
  computeAllocations,
  computeSymbolPerformance,
  alignBenchmarkSeries,
} from "@/lib/analytics/metrics";
import { generateInsights } from "@/lib/analytics/insights";

let passed = 0;
let failed = 0;
const failures = [];

function assert(cond, msg) {
  if (cond) {
    passed++;
    console.log(`  PASS  ${msg}`);
  } else {
    failed++;
    failures.push(msg);
    console.log(`  FAIL  ${msg}`);
  }
}

function eq(actual, expected, eps, msg) {
  assert(Math.abs(actual - expected) <= eps, `${msg} (expected ${expected}, got ${actual})`);
}

function point(date, equity) {
  return { date, equity, cash: equity, positionsValue: 0, invested: 10000 };
}

function trade(overrides) {
  return {
    id: "trd_" + Math.random().toString(36).slice(2),
    symbol: "TEST",
    assetClass: "stock",
    quantity: 1,
    entryPrice: 100,
    exitPrice: 100,
    entryAt: 0,
    exitAt: 0,
    realizedPnl: 0,
    realizedPnlPercent: 0,
    fees: 0,
    holdingPeriodHours: 0,
    entryNote: null,
    exitNote: null,
    ...overrides,
  };
}

// =========================================================================
console.log("== computePerformanceMetrics: hand-verified Sharpe / drawdown ==");
// Equity built from exact daily returns [1%, -2%, 1.5%, 0.5%, -1%] off
// 10000 starting capital. Independently computed with plain arithmetic
// (not by calling the function under test) to get the "known answer":
//   equity  = [10000, 10100, 9898, 10046.47, 10096.70235, 9995.735326...]
//   mean(returns) = 0 exactly (they cancel out by construction)
//   sample stdDev = 0.0145773797...  -> annualized vol = 23.1409%
//   sharpe  = (0 - 0.04) / 0.231409        = -0.1729
//   sortino = (0 - 0.04) / downsideDevAnn  = -0.1594  (downside = [-2%, -1%])
//   maxDrawdown (peak 10100 -> trough 9898) = 2.00% exactly (202/10100)
//   currentDrawdown (peak 10100 -> last 9995.735326) = 1.0323%
//   totalReturnPercent vs startingCapital 10000 = -0.0426% -> rounds to -0.04
{
  const returns = [0.01, -0.02, 0.015, 0.005, -0.01];
  let equity = 10000;
  const curve = [point("2026-01-01", equity)];
  const dates = ["2026-01-02", "2026-01-03", "2026-01-04", "2026-01-05", "2026-01-06"];
  returns.forEach((r, i) => {
    equity = equity * (1 + r);
    curve.push(point(dates[i], equity));
  });

  const m = computePerformanceMetrics(curve, 10000);
  eq(m.totalReturnPercent, -0.04, 0.01, "totalReturnPercent");
  assert(m.cagr === null, `cagr is null under 30 days of history (got ${m.cagr})`);
  eq(m.volatility, 23.14, 0.02, "volatility (annualized stddev)");
  eq(m.sharpeRatio, -0.17, 0.01, "sharpeRatio");
  eq(m.sortinoRatio, -0.16, 0.01, "sortinoRatio");
  eq(m.maxDrawdown, 2.0, 0.001, "maxDrawdown");
  eq(m.currentDrawdown, 1.03, 0.01, "currentDrawdown");
  eq(m.bestDayPercent, 1.5, 0.001, "bestDayPercent");
  eq(m.worstDayPercent, -2.0, 0.001, "worstDayPercent");
}

// =========================================================================
console.log("\n== computePerformanceMetrics: CAGR over a known 40-day span ==");
// 10% total return over exactly 40 days -> CAGR = 1.1^(365/40) - 1.
// Precomputed: 1.1^9.125 = 2.257247... -> 125.72% CAGR.
{
  const curve = [point("2026-01-01", 10000), point("2026-02-10", 11000)];
  const m = computePerformanceMetrics(curve, 10000);
  const expectedCagr = (Math.pow(1.1, 365 / 40) - 1) * 100;
  assert(m.cagr !== null, "cagr is non-null once span >= 30 days");
  eq(m.cagr, expectedCagr, 0.05, `cagr matches 1.1^(365/40)-1 (${expectedCagr.toFixed(2)}%)`);
}

// =========================================================================
console.log("\n== computePerformanceMetrics: degenerate cases ==");
{
  const empty = computePerformanceMetrics([], 10000);
  assert(empty.cagr === null && empty.volatility === null && empty.sharpeRatio === null, "empty curve -> all nulls");
  assert(empty.maxDrawdown === 0 && empty.currentDrawdown === 0, "empty curve -> drawdowns are 0, not NaN");

  const oneDay = computePerformanceMetrics([point("2026-01-01", 10000)], 10000);
  assert(oneDay.volatility === null, "single day of history -> volatility null (no return computable)");
  assert(oneDay.sharpeRatio === null, "single day of history -> sharpe null");
  assert(Number.isFinite(oneDay.maxDrawdown), "single day -> maxDrawdown is a finite number (0)");
}

// =========================================================================
console.log("\n== computeTradingStats: known trade set ==");
// wins [100, 50, 30], losses [-40, -20], in that chronological order.
{
  const trades = [
    trade({ realizedPnl: 100, holdingPeriodHours: 10, exitAt: 1 }),
    trade({ realizedPnl: -40, holdingPeriodHours: 5, exitAt: 2 }),
    trade({ realizedPnl: 50, holdingPeriodHours: 20, exitAt: 3 }),
    trade({ realizedPnl: -20, holdingPeriodHours: 15, exitAt: 4 }),
    trade({ realizedPnl: 30, holdingPeriodHours: 8, exitAt: 5 }),
  ];
  const s = computeTradingStats(trades, 12.34);
  assert(s.totalTrades === 5, "totalTrades = 5");
  assert(s.winningTrades === 3 && s.losingTrades === 2, "3 wins, 2 losses");
  eq(s.winRate, 60, 0.001, "winRate = 60%");
  eq(s.averageWin, 60, 0.001, "averageWin = (100+50+30)/3 = 60");
  eq(s.averageLoss, 30, 0.001, "averageLoss = (40+20)/2 = 30");
  eq(s.profitFactor, 3, 0.001, "profitFactor = 180/60 = 3");
  eq(s.expectancy, 24, 0.001, "expectancy = 60*0.6 - 30*0.4 = 24");
  assert(s.largestWin === 100 && s.largestLoss === -40, "largest win/loss");
  eq(s.averageHoldingHours, 11.6, 0.001, "averageHoldingHours = 58/5 = 11.6");
  assert(s.totalFeesPaid === 12.34, "totalFeesPaid passes through unchanged");
  assert(s.longestWinStreak === 1 && s.longestLossStreak === 1, "win/loss/win/loss/win -> streaks of 1");
}

console.log("\n== computeTradingStats: streak detection over a longer chronological run ==");
// win win win loss loss win win -> longest win streak 3, longest loss streak 2
{
  const pnls = [10, 20, 30, -5, -10, 15, 25];
  const trades = pnls.map((pnl, i) => trade({ realizedPnl: pnl, exitAt: i }));
  const s = computeTradingStats(trades, 0);
  assert(s.longestWinStreak === 3, `longestWinStreak = 3 (got ${s.longestWinStreak})`);
  assert(s.longestLossStreak === 2, `longestLossStreak = 2 (got ${s.longestLossStreak})`);
}

console.log("\n== computeTradingStats: degenerate cases ==");
{
  const zero = computeTradingStats([], 0);
  assert(zero.totalTrades === 0 && zero.profitFactor === 0 && zero.winRate === 0, "zero trades -> zeros, not NaN/Infinity");

  const allWins = computeTradingStats([trade({ realizedPnl: 50 }), trade({ realizedPnl: 30 }), trade({ realizedPnl: 20 })], 0);
  assert(allWins.profitFactor === Infinity, `all-wins -> profitFactor Infinity (got ${allWins.profitFactor})`);
  eq(allWins.averageLoss, 0, 0.001, "all-wins -> averageLoss is 0");
  eq(allWins.expectancy, 100 / 3, 0.01, "all-wins -> expectancy equals averageWin (both cent-rounded)");

  const allLosses = computeTradingStats([trade({ realizedPnl: -10 }), trade({ realizedPnl: -20 }), trade({ realizedPnl: -5 })], 0);
  eq(allLosses.profitFactor, 0, 0.001, `all-losses -> profitFactor 0, not Infinity or NaN (got ${allLosses.profitFactor})`);
  assert(allLosses.winRate === 0, "all-losses -> winRate 0");
}

// =========================================================================
console.log("\n== computeAllocations & computeSymbolPerformance ==");
{
  const positions = [
    { symbol: "AAPL", name: "Apple", assetClass: "stock", marketValue: 600, unrealizedPnl: 50 },
    { symbol: "BTC-USD", name: "Bitcoin", assetClass: "crypto", marketValue: 400, unrealizedPnl: -10 },
  ];
  const { bySymbol, byAssetClass } = computeAllocations(positions);
  eq(bySymbol.find((s) => s.label === "AAPL").percent, 60, 0.001, "AAPL is 60% of positions value");
  eq(bySymbol.find((s) => s.label === "BTC-USD").percent, 40, 0.001, "BTC-USD is 40%");
  eq(byAssetClass.find((s) => s.label === "stock").percent, 60, 0.001, "stock bucket 60%");
  eq(byAssetClass.find((s) => s.label === "crypto").percent, 40, 0.001, "crypto bucket 40%");

  const trades = [trade({ symbol: "AAPL", realizedPnl: 25 }), trade({ symbol: "AAPL", realizedPnl: -5 })];
  const perf = computeSymbolPerformance(positions, trades);
  const aapl = perf.find((p) => p.symbol === "AAPL");
  eq(aapl.realizedPnl, 20, 0.001, "AAPL realized P&L sums both trades (25 - 5)");
  eq(aapl.unrealizedPnl, 50, 0.001, "AAPL unrealized P&L comes from the live position");
  eq(aapl.totalPnl, 70, 0.001, "AAPL totalPnl = realized + unrealized");
  assert(aapl.trades === 2, "AAPL trade count = 2");
}

// =========================================================================
console.log("\n== alignBenchmarkSeries: known normalization and alpha ==");
// Portfolio equity [10000, 10200, 10100, 10500] -> normalized [100, 102, 101, 105]
// Benchmark close  [500,   510,   505,   520]   -> normalized [100, 102, 101, 104]
// portfolioReturn = 5%, benchmarkReturn = 4%, alpha = +1%
{
  const days = [
    Date.UTC(2026, 2, 2, 16, 0, 0), // 2026-03-02, noon ET (before DST, UTC-5)
    Date.UTC(2026, 2, 3, 16, 0, 0),
    Date.UTC(2026, 2, 4, 16, 0, 0),
    Date.UTC(2026, 2, 5, 16, 0, 0),
  ];
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
  const dateStrings = days.map((ms) => fmt.format(new Date(ms)));

  const curve = [10000, 10200, 10100, 10500].map((equity, i) => point(dateStrings[i], equity));
  const candles = [500, 510, 505, 520].map((close, i) => ({
    time: days[i] / 1000,
    open: close,
    high: close,
    low: close,
    close,
    volume: 0,
  }));

  const bench = alignBenchmarkSeries(curve, candles, "SPY");
  assert(bench !== null, "alignBenchmarkSeries returns a comparison, not null");
  eq(bench.series[0].portfolio, 100, 0.001, "portfolio series starts at 100");
  eq(bench.series[0].benchmark, 100, 0.001, "benchmark series starts at 100");
  eq(bench.series[3].portfolio, 105, 0.001, "portfolio day 4 normalized to 105");
  eq(bench.series[3].benchmark, 104, 0.001, "benchmark day 4 normalized to 104");
  eq(bench.portfolioReturnPercent, 5, 0.001, "portfolioReturnPercent = 5%");
  eq(bench.benchmarkReturnPercent, 4, 0.001, "benchmarkReturnPercent = 4%");
  eq(bench.alphaPercent, 1, 0.001, "alphaPercent = portfolio - benchmark = +1%");
}

console.log("\n== alignBenchmarkSeries: degenerate cases ==");
{
  assert(alignBenchmarkSeries([], [{ time: 0, open: 1, high: 1, low: 1, close: 1, volume: 0 }], "SPY") === null, "empty equity curve -> null, not a throw");
  assert(alignBenchmarkSeries([point("2026-01-01", 10000)], [], "SPY") === null, "empty candles -> null, not a throw");
}

// =========================================================================
console.log("\n== generateInsights: stays silent on a thin/empty account ==");
{
  const emptyCtx = {
    portfolio: { cash: 5000, reservedCash: 0, positionsValue: 0, totalEquity: 5000, startingCapital: 5000, totalPnl: 0, totalPnlPercent: 0, dayPnl: 0, dayPnlPercent: 0, realizedPnl: 0, unrealizedPnl: 0, totalFees: 0, positionCount: 0, investedPercent: 0 },
    positions: [],
    trades: [],
    stats: computeTradingStats([], 0),
    performance: computePerformanceMetrics([], 5000),
    accountCreatedAt: Date.now(),
  };
  const insights = generateInsights(emptyCtx);
  assert(Array.isArray(insights) && insights.length === 0, `brand-new empty account emits no insights (got ${insights.length}: ${insights.map((i) => i.id).join(", ")})`);
}

console.log("\n== generateInsights: fires only once real signal exists ==");
{
  // Heavy concentration should fire regardless of trade history.
  const concentratedCtx = {
    portfolio: { cash: 1000, reservedCash: 0, positionsValue: 9000, totalEquity: 10000, startingCapital: 10000, totalPnl: 0, totalPnlPercent: 0, dayPnl: 0, dayPnlPercent: 0, realizedPnl: 0, unrealizedPnl: 0, totalFees: 0, positionCount: 1, investedPercent: 90 },
    positions: [{ symbol: "AAPL", name: "Apple", assetClass: "stock", quantity: 10, averageCost: 900, costBasis: 9000, currentPrice: 900, marketValue: 9000, unrealizedPnl: 0, unrealizedPnlPercent: 0, dayPnl: 0, dayPnlPercent: 0, allocationPercent: 90, openedAt: Date.now() }],
    trades: [],
    stats: computeTradingStats([], 0),
    performance: computePerformanceMetrics([], 10000),
    accountCreatedAt: Date.now(),
  };
  const insights = generateInsights(concentratedCtx);
  assert(insights.some((i) => i.id === "concentration-AAPL"), `90% in one symbol triggers a concentration insight (got: ${insights.map((i) => i.id).join(", ")})`);

  // Same concentration, but idle-cash coaching must NOT fire for a fresh (0-day-old) account.
  const freshHighCashCtx = { ...concentratedCtx, accountCreatedAt: Date.now() };
  assert(!generateInsights(freshHighCashCtx).some((i) => i.id === "idle-cash"), "idle-cash insight does not fire on a brand-new account even with high cash%");

  const oldHighCashCtx = {
    ...concentratedCtx,
    portfolio: { ...concentratedCtx.portfolio, cash: 8000, positionsValue: 2000, totalEquity: 10000 },
    positions: [],
    accountCreatedAt: Date.now() - 10 * 24 * 60 * 60 * 1000,
  };
  assert(generateInsights(oldHighCashCtx).some((i) => i.id === "idle-cash"), "idle-cash insight fires once the account is old enough and cash% is high");
}

// =========================================================================
console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.log("\nFailures:");
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
}
