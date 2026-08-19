/** Assembles `PortfolioSummary` from the account, live positions and history. */

import type { DatabaseSync } from "node:sqlite";
import { getDb } from "@/lib/db";
import type { PortfolioSummary } from "@/lib/types";
import { getAccountRow } from "./ledger";
import { getLivePositions } from "./positions";
import { roundCents } from "./pricing";

function realizedPnlToDate(db: DatabaseSync): number {
  const row = db.prepare("SELECT COALESCE(SUM(realized_pnl), 0) AS total FROM trades").get() as { total: number };
  return roundCents(row.total);
}

/** All fees paid across every fill, whether or not the position has closed. */
function totalFeesPaid(db: DatabaseSync): number {
  const row = db.prepare("SELECT COALESCE(SUM(fees), 0) AS total FROM orders").get() as { total: number };
  return roundCents(row.total);
}

export async function getPortfolioSummary(): Promise<PortfolioSummary> {
  const db = getDb();
  const account = getAccountRow(db);
  const positions = await getLivePositions(db);

  const positionsValue = roundCents(positions.reduce((sum, p) => sum + p.marketValue, 0));
  const totalEquity = roundCents(account.cash + positionsValue);
  const totalPnl = roundCents(totalEquity - account.starting_capital);
  const totalPnlPercent =
    account.starting_capital !== 0 ? roundCents((totalPnl / account.starting_capital) * 100) : 0;

  // Cash doesn't move intraday on its own, so the day's swing is entirely
  // from positions — same convention `getLivePositions` uses per-symbol.
  const dayPnl = roundCents(positions.reduce((sum, p) => sum + p.dayPnl, 0));
  const previousEquity = totalEquity - dayPnl;
  const dayPnlPercent = previousEquity !== 0 ? roundCents((dayPnl / previousEquity) * 100) : 0;

  return {
    cash: account.cash,
    reservedCash: account.reserved_cash,
    positionsValue,
    totalEquity,
    startingCapital: account.starting_capital,
    totalPnl,
    totalPnlPercent,
    dayPnl,
    dayPnlPercent,
    realizedPnl: realizedPnlToDate(db),
    unrealizedPnl: roundCents(positions.reduce((sum, p) => sum + p.unrealizedPnl, 0)),
    totalFees: totalFeesPaid(db),
    positionCount: positions.length,
    investedPercent: totalEquity !== 0 ? roundCents((positionsValue / totalEquity) * 100) : 0,
  };
}
