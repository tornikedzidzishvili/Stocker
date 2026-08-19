/** Assembles `AnalyticsResponse` — the one function `GET /api/analytics` calls. */

import { getDb } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { getProfile } from "@/lib/market";
import type { AllocationSlice, AnalyticsResponse, Position } from "@/lib/types";
import { getAccountRow } from "@/lib/engine/ledger";
import { getLivePositions } from "@/lib/engine/positions";
import { listTrades } from "@/lib/engine/trades";
import { getPortfolioSummary } from "@/lib/engine/portfolio";
import { ensureTodaySnapshot } from "@/lib/engine/snapshot";
import { roundCents } from "@/lib/engine/pricing";
import {
  computeAllocations,
  computeBenchmark,
  computePerformanceMetrics,
  computeSymbolPerformance,
  computeTradingStats,
  getEquityCurve,
} from "./metrics";
import { generateInsights } from "./insights";

async function computeSectorAllocation(positions: Position[]): Promise<AllocationSlice[]> {
  if (positions.length === 0) return [];
  const totalValue = positions.reduce((sum, p) => sum + p.marketValue, 0);
  const sectorValues = new Map<string, number>();

  await Promise.all(
    positions.map(async (p) => {
      let sector = p.assetClass === "crypto" ? "Crypto" : "Other";
      try {
        const profile = await getProfile(p.symbol);
        if (profile.sector) sector = profile.sector;
      } catch {
        // Profile lookup is best-effort; fall back to the asset-class bucket.
      }
      sectorValues.set(sector, (sectorValues.get(sector) ?? 0) + p.marketValue);
    }),
  );

  return Array.from(sectorValues.entries())
    .map(([label, value]) => ({ label, value, percent: totalValue > 0 ? roundCents((value / totalValue) * 100) : 0 }))
    .sort((a, b) => b.value - a.value);
}

export async function buildAnalyticsResponse(benchmarkSymbolOverride?: string): Promise<AnalyticsResponse> {
  // Guarantees today's equity point exists even if nobody has polled
  // /api/engine/tick yet — a brand-new account still charts.
  await ensureTodaySnapshot();

  const db = getDb();
  const account = getAccountRow(db);
  const settings = getSettings();
  const benchmarkSymbol = benchmarkSymbolOverride || settings.benchmarkSymbol;

  const [positions, portfolio] = await Promise.all([getLivePositions(db), getPortfolioSummary()]);
  const trades = listTrades();
  const curve = getEquityCurve();

  const performance = computePerformanceMetrics(curve, account.starting_capital);
  const stats = computeTradingStats(trades, portfolio.totalFees);
  const { bySymbol, byAssetClass } = computeAllocations(positions);
  const [allocationBySector, benchmark] = await Promise.all([
    computeSectorAllocation(positions),
    computeBenchmark(curve, benchmarkSymbol, account.created_at),
  ]);
  const symbolPerformance = computeSymbolPerformance(positions, trades);
  const insights = generateInsights({
    portfolio,
    positions,
    trades,
    stats,
    performance,
    accountCreatedAt: account.created_at,
  });

  return {
    performance,
    stats,
    equityCurve: curve,
    benchmark,
    allocationBySymbol: bySymbol,
    allocationByAssetClass: byAssetClass,
    allocationBySector,
    symbolPerformance,
    insights,
  };
}
