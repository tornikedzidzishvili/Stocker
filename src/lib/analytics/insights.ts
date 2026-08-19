/**
 * Plain-language coaching derived from the real numbers — this is the whole
 * point of Stocker (CONTRACTS.md section 7). Every insight must be backed
 * by a concrete `metric`; nothing fires as filler, and nothing fires until
 * there's enough history to say something meaningful.
 */

import type { Insight, PerformanceMetrics, Position, PortfolioSummary, Trade, TradingStats } from "@/lib/types";

const MIN_TRADES_FOR_COACHING = 3;
const MIN_ACCOUNT_AGE_DAYS_FOR_CASH_COACHING = 3;
const CONCENTRATION_THRESHOLD = 35;
const IDLE_CASH_THRESHOLD = 70; // percent of equity sitting in cash
const DRAWDOWN_WARNING_THRESHOLD = 10;

export interface InsightContext {
  portfolio: PortfolioSummary;
  positions: Position[];
  trades: Trade[];
  stats: TradingStats;
  performance: PerformanceMetrics;
  accountCreatedAt: number;
}

export function generateInsights(ctx: InsightContext): Insight[] {
  const insights: Insight[] = [];
  const accountAgeDays = (Date.now() - ctx.accountCreatedAt) / (24 * 60 * 60 * 1000);

  // --- concentration -------------------------------------------------------
  const biggest = [...ctx.positions].sort((a, b) => b.allocationPercent - a.allocationPercent)[0];
  if (biggest && biggest.allocationPercent > CONCENTRATION_THRESHOLD) {
    insights.push({
      id: `concentration-${biggest.symbol}`,
      tone: "warning",
      title: "One position is a big share of your portfolio",
      body: `${biggest.symbol} is ${biggest.allocationPercent.toFixed(0)}% of your total equity. A single bad day in that name will move your whole account — spreading risk across more positions smooths that out.`,
      metric: `${biggest.allocationPercent.toFixed(0)}% in ${biggest.symbol}`,
    });
  }

  // --- idle cash -----------------------------------------------------------
  if (accountAgeDays >= MIN_ACCOUNT_AGE_DAYS_FOR_CASH_COACHING && ctx.portfolio.totalEquity > 0) {
    const cashPercent = (ctx.portfolio.cash / ctx.portfolio.totalEquity) * 100;
    if (cashPercent > IDLE_CASH_THRESHOLD) {
      insights.push({
        id: "idle-cash",
        tone: "neutral",
        title: "Most of your account is sitting in cash",
        body: `${cashPercent.toFixed(0)}% of your equity is uninvested. That's safe, but it also means most of your money isn't participating in the market you're trying to learn to read.`,
        metric: `${cashPercent.toFixed(0)}% cash`,
      });
    }
  }

  // --- drawdown --------------------------------------------------------------
  if (ctx.performance.currentDrawdown > DRAWDOWN_WARNING_THRESHOLD) {
    insights.push({
      id: "drawdown",
      tone: "warning",
      title: "You're in a meaningful drawdown",
      body: `Your equity is ${ctx.performance.currentDrawdown.toFixed(1)}% below its peak. Drawdowns are normal, but it's worth asking whether the positions causing it still match your original thesis.`,
      metric: `-${ctx.performance.currentDrawdown.toFixed(1)}% from peak`,
    });
  }

  if (ctx.stats.totalTrades < MIN_TRADES_FOR_COACHING) return insights;

  // --- fee drag --------------------------------------------------------------
  const grossMagnitude = Math.abs(ctx.portfolio.totalPnl);
  const feeDragPercent = grossMagnitude > 0 ? (ctx.stats.totalFeesPaid / grossMagnitude) * 100 : ctx.stats.totalFeesPaid > 0 ? 100 : 0;
  if (ctx.stats.totalFeesPaid > 0 && feeDragPercent > 15) {
    insights.push({
      id: "fee-drag",
      tone: "warning",
      title: "Fees are eating a real chunk of your results",
      body: `You've paid $${ctx.stats.totalFeesPaid.toFixed(2)} in fees and slippage, which is about ${feeDragPercent.toFixed(0)}% of your total P&L. Trading less often, or in larger size less frequently, would let more of your edge reach your account.`,
      metric: `$${ctx.stats.totalFeesPaid.toFixed(2)} in fees`,
    });
  }

  // --- cutting winners early / riding losers ---------------------------------
  const wins = ctx.trades.filter((t) => t.realizedPnl > 0);
  const losses = ctx.trades.filter((t) => t.realizedPnl < 0);
  if (wins.length >= MIN_TRADES_FOR_COACHING && losses.length >= MIN_TRADES_FOR_COACHING) {
    const avgWinHold = wins.reduce((s, t) => s + t.holdingPeriodHours, 0) / wins.length;
    const avgLossHold = losses.reduce((s, t) => s + t.holdingPeriodHours, 0) / losses.length;
    if (avgLossHold > avgWinHold * 1.4 && ctx.stats.averageLoss > ctx.stats.averageWin) {
      insights.push({
        id: "cutting-winners-early",
        tone: "warning",
        title: "You're holding losers longer than winners",
        body: `On average you hold a losing trade for ${avgLossHold.toFixed(0)}h versus ${avgWinHold.toFixed(0)}h for a winner, and your average loss ($${ctx.stats.averageLoss.toFixed(2)}) is bigger than your average win ($${ctx.stats.averageWin.toFixed(2)}). That's the classic "cut winners short, let losers run" pattern — it's usually better the other way around.`,
        metric: `${avgLossHold.toFixed(0)}h vs ${avgWinHold.toFixed(0)}h avg hold`,
      });
    }
  }

  // --- positive reinforcement ---------------------------------------------
  if (
    ctx.stats.totalTrades >= 5 &&
    ctx.stats.winRate >= 55 &&
    Number.isFinite(ctx.stats.profitFactor) &&
    ctx.stats.profitFactor > 1.3
  ) {
    insights.push({
      id: "positive-edge",
      tone: "positive",
      title: "Your results show a real edge so far",
      body: `A ${ctx.stats.winRate.toFixed(0)}% win rate and a profit factor of ${ctx.stats.profitFactor.toFixed(2)} over ${ctx.stats.totalTrades} trades is a solid track record. Keep journaling why each trade worked so you can repeat it.`,
      metric: `${ctx.stats.profitFactor.toFixed(2)} profit factor`,
    });
  }

  return insights;
}
