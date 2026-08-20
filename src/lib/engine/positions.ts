/**
 * Position accounting: weighted-average cost basis on the way in, realized
 * P&L (written to `trades`) on the way out. Long-only — a sell can never
 * exceed what's held, that's enforced by validation before this runs.
 */

import type { DatabaseSync } from "node:sqlite";
import { newId } from "@/lib/db";
import type { AssetClass, Position } from "@/lib/types";
import { getQuotes } from "@/lib/market";
import { roundCents, roundPrecise } from "./pricing";

interface PositionRow {
  symbol: string;
  name: string;
  asset_class: AssetClass;
  quantity: number;
  average_cost: number;
  opened_at: number;
  updated_at: number;
  entry_note: string | null;
}

export function getPositionRow(db: DatabaseSync, symbol: string): PositionRow | undefined {
  return db.prepare("SELECT * FROM positions WHERE symbol = ?").get(symbol) as unknown as PositionRow | undefined;
}

export function listPositionRows(db: DatabaseSync): PositionRow[] {
  return db.prepare("SELECT * FROM positions ORDER BY opened_at ASC").all() as unknown as PositionRow[];
}

/**
 * Averaging up (a second buy on an already-open position) combines notes
 * rather than keeping only the first or only the latest — the trader wrote
 * both rationales for a reason ("breakout above 310", then later "adding on
 * the pullback"), and picking one would silently throw the other away. A
 * note-less buy leaves the existing note untouched.
 */
function combineEntryNotes(existing: string | null, incoming: string | null | undefined): string | null {
  const trimmed = incoming?.trim();
  if (!trimmed) return existing;
  if (!existing) return trimmed;
  return `${existing}\n---\n${trimmed}`;
}

/** Applies a buy fill to the position, extending the weighted-average cost. */
export function applyBuyFill(
  db: DatabaseSync,
  symbol: string,
  name: string,
  assetClass: AssetClass,
  quantity: number,
  price: number,
  fees: number,
  now: number,
  note?: string | null,
): void {
  // Cost basis includes fees per the Position contract ("average cost,
  // fees included"), so a round-trip that pays fees on both legs shows up
  // honestly in unrealized P&L rather than being hidden until the sale.
  const totalCost = price * quantity + fees;
  const existing = getPositionRow(db, symbol);

  // average_cost is a per-unit price, not a dollar total: cent-rounding it
  // is what turned a real $0.07513 DOGE cost into a stored $0.08 (and would
  // round a sub-cent asset like SHIB to a flat, division-by-zero $0) — see
  // `roundPrecise`'s doc comment. Only *totals* (cash, fees, notional) round
  // to cents; this rounds to 1e-8 purely to kill float dust.
  if (!existing) {
    // A fresh open (including re-opening after a prior full close, since
    // that deletes the row) starts with just this buy's note.
    db.prepare(
      `INSERT INTO positions (symbol, name, asset_class, quantity, average_cost, opened_at, updated_at, entry_note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(symbol, name, assetClass, quantity, roundPrecise(totalCost / quantity), now, now, note?.trim() || null);
    return;
  }

  const newQuantity = existing.quantity + quantity;
  const newAverageCost = (existing.quantity * existing.average_cost + totalCost) / newQuantity;
  db.prepare("UPDATE positions SET quantity = ?, average_cost = ?, updated_at = ?, entry_note = ? WHERE symbol = ?").run(
    newQuantity,
    roundPrecise(newAverageCost),
    now,
    combineEntryNotes(existing.entry_note, note),
    symbol,
  );
}

export interface ClosePortionResult {
  tradeId: string;
  realizedPnl: number;
  quantitySold: number;
  remainingQuantity: number;
}

/**
 * Applies a sell fill: reduces (or fully closes) the position and writes a
 * `trades` round-trip row. Caller must have already validated `quantity`
 * does not exceed what's held. `entryNote` on the resulting trade comes
 * from the position itself (the buy-side rationale accumulated by
 * `applyBuyFill`), not from the caller — a sell doesn't get to rewrite why
 * the position was opened.
 */
export function applySellFill(
  db: DatabaseSync,
  symbol: string,
  assetClass: AssetClass,
  quantity: number,
  price: number,
  fees: number,
  now: number,
  exitNote: string | null,
): ClosePortionResult {
  const position = getPositionRow(db, symbol);
  if (!position) throw new Error(`No open position in ${symbol} to sell`);
  const entryNote = position.entry_note;
  // node:sqlite's bind() rejects `undefined` outright (only null/string/
  // number/bigint/Buffer are valid) — normalize defensively in case a
  // caller passes an optional field straight through without defaulting it.
  const normalizedExitNote = exitNote ?? null;

  const proceeds = roundCents(price * quantity - fees);
  const costBasisSold = roundCents(position.average_cost * quantity);
  const realizedPnl = roundCents(proceeds - costBasisSold);
  const realizedPnlPercent = costBasisSold !== 0 ? roundCents((realizedPnl / costBasisSold) * 100) : 0;
  const holdingPeriodHours = Math.round((now - position.opened_at) / (60 * 60 * 1000));

  const tradeId = newId("trd");
  db.prepare(
    `INSERT INTO trades
       (id, symbol, asset_class, quantity, entry_price, exit_price, entry_at, exit_at,
        realized_pnl, realized_pnl_percent, fees, holding_period_hours, entry_note, exit_note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    tradeId,
    symbol,
    assetClass,
    quantity,
    position.average_cost,
    price,
    position.opened_at,
    now,
    realizedPnl,
    realizedPnlPercent,
    fees,
    holdingPeriodHours,
    entryNote,
    normalizedExitNote,
  );

  // Tiny float dust below a hundred-thousandth of a share/coin counts as
  // fully closed, otherwise rounding could strand an unsellable sliver.
  const remainingQuantity = position.quantity - quantity;
  if (remainingQuantity <= 1e-6) {
    db.prepare("DELETE FROM positions WHERE symbol = ?").run(symbol);
  } else {
    db.prepare("UPDATE positions SET quantity = ?, updated_at = ? WHERE symbol = ?").run(
      remainingQuantity,
      now,
      symbol,
    );
  }

  return { tradeId, realizedPnl, quantitySold: quantity, remainingQuantity: Math.max(0, remainingQuantity) };
}

/** Live positions marked from current quotes, falling back to cost basis (never 0) if a quote is unavailable. */
export async function getLivePositions(db: DatabaseSync): Promise<Position[]> {
  const rows = listPositionRows(db);
  if (rows.length === 0) return [];

  const quotesBySymbol = new Map<string, { price: number; previousClose: number }>();
  try {
    const quotes = await getQuotes(rows.map((r) => r.symbol));
    for (const q of quotes) quotesBySymbol.set(q.symbol, { price: q.price, previousClose: q.previousClose });
  } catch {
    // Market facade unreachable — every position falls back to cost basis below.
  }

  const totalMarketValue = rows.reduce((sum, r) => {
    const quote = quotesBySymbol.get(r.symbol);
    const price = quote?.price ?? r.average_cost;
    return sum + price * r.quantity;
  }, 0);

  return rows.map((r) => {
    const quote = quotesBySymbol.get(r.symbol);
    // No live quote: mark at cost so the position reads as flat rather than
    // a false zero, and note it's not a real-time price via dayPnl = 0.
    const currentPrice = quote?.price ?? r.average_cost;
    const previousClose = quote?.previousClose ?? r.average_cost;
    const costBasis = roundCents(r.quantity * r.average_cost);
    const marketValue = roundCents(r.quantity * currentPrice);
    const unrealizedPnl = roundCents(marketValue - costBasis);

    return {
      symbol: r.symbol,
      name: r.name,
      assetClass: r.asset_class,
      quantity: r.quantity,
      averageCost: r.average_cost,
      costBasis,
      currentPrice,
      marketValue,
      unrealizedPnl,
      unrealizedPnlPercent: costBasis !== 0 ? roundCents((unrealizedPnl / costBasis) * 100) : 0,
      dayPnl: roundCents((currentPrice - previousClose) * r.quantity),
      dayPnlPercent: previousClose !== 0 ? roundCents(((currentPrice - previousClose) / previousClose) * 100) : 0,
      allocationPercent: totalMarketValue !== 0 ? roundCents((marketValue / totalMarketValue) * 100) : 0,
      openedAt: r.opened_at,
    };
  });
}
