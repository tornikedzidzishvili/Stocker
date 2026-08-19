/**
 * Daily equity curve. One row per calendar day (America/New_York, the
 * market's timezone), upserted so re-running the same day is idempotent.
 */

import type { DatabaseSync } from "node:sqlite";
import { getDb, transaction } from "@/lib/db";
import { getQuotes } from "@/lib/market";
import { listPositionRows } from "./positions";
import { getAccountRow } from "./ledger";
import { roundCents } from "./pricing";

const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** `yyyy-mm-dd` in America/New_York — en-CA formats that way natively. */
export function etDateString(ts: number): string {
  return dateFormatter.format(new Date(ts));
}

/** All-time deposits, for the equity curve's time-weighted-return math. */
function totalInvested(db: DatabaseSync): number {
  const row = db
    .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM cash_ledger WHERE kind = 'deposit'")
    .get() as { total: number };
  return row.total;
}

/**
 * Writes today's `equity_snapshots` row from whatever quotes are on hand —
 * a position missing from `quotesBySymbol` marks at cost, same fallback as
 * `getLivePositions`. Synchronous so it can run inside a `transaction()`.
 */
export function writeEquitySnapshotSync(db: DatabaseSync, quotesBySymbol: Map<string, number>, now: number): void {
  const account = getAccountRow(db);
  const positions = listPositionRows(db);
  const positionsValue = positions.reduce(
    (sum, p) => sum + (quotesBySymbol.get(p.symbol) ?? p.average_cost) * p.quantity,
    0,
  );
  const equity = roundCents(account.cash + positionsValue);
  const date = etDateString(now);

  db.prepare(
    `INSERT INTO equity_snapshots (date, equity, cash, positions_value, invested, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET
       equity = excluded.equity, cash = excluded.cash,
       positions_value = excluded.positions_value, invested = excluded.invested, created_at = excluded.created_at`,
  ).run(date, equity, account.cash, roundCents(positionsValue), totalInvested(db), now);
}

/**
 * Fetches fresh quotes for every held position and (re)writes today's
 * snapshot. Called from the analytics/portfolio routes so a brand-new
 * account — or one nobody has polled `/api/engine/tick` for today — still
 * has a point to chart, and from `tick()` itself to build history over time.
 */
export async function ensureTodaySnapshot(): Promise<void> {
  const db = getDb();
  const positions = listPositionRows(db);
  const quotesBySymbol = new Map<string, number>();
  if (positions.length > 0) {
    try {
      const quotes = await getQuotes(positions.map((p) => p.symbol));
      for (const q of quotes) quotesBySymbol.set(q.symbol, q.price);
    } catch {
      // Market facade unreachable — snapshot still lands, marked at cost.
    }
  }
  transaction((db) => writeEquitySnapshotSync(db, quotesBySymbol, Date.now()));
}
