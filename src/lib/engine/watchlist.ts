import { getDb } from "@/lib/db";
import { getQuote } from "@/lib/market";
import type { WatchlistItem } from "@/lib/types";
import { ValidationError } from "./errors";

interface WatchlistRow {
  symbol: string;
  name: string;
  asset_class: "stock" | "crypto";
  note: string | null;
  sort_order: number;
  added_at: number;
}

function toItem(row: WatchlistRow): WatchlistItem {
  return { symbol: row.symbol, name: row.name, assetClass: row.asset_class, addedAt: row.added_at, note: row.note };
}

export function listWatchlist(): WatchlistItem[] {
  const rows = getDb().prepare("SELECT * FROM watchlist ORDER BY sort_order ASC, added_at ASC").all() as unknown as WatchlistRow[];
  return rows.map(toItem);
}

export async function addToWatchlist(symbol: string, note?: string): Promise<WatchlistItem> {
  const db = getDb();
  let quote;
  try {
    quote = await getQuote(symbol);
  } catch {
    throw new ValidationError(`Unknown symbol "${symbol}"`);
  }
  const now = Date.now();
  const nextOrder = db.prepare("SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM watchlist").get() as { n: number };
  db.prepare(
    `INSERT INTO watchlist (symbol, name, asset_class, note, sort_order, added_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(symbol) DO UPDATE SET note = excluded.note`,
  ).run(quote.symbol, quote.name, quote.assetClass, note ?? null, nextOrder.n, now);
  const row = db.prepare("SELECT * FROM watchlist WHERE symbol = ?").get(quote.symbol) as unknown as WatchlistRow;
  return toItem(row);
}

export function removeFromWatchlist(symbol: string): void {
  const result = getDb().prepare("DELETE FROM watchlist WHERE symbol = ?").run(symbol);
  if (result.changes === 0) throw new ValidationError(`"${symbol}" is not on the watchlist`);
}
