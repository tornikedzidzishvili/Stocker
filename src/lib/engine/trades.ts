import { getDb } from "@/lib/db";
import type { Trade } from "@/lib/types";

export interface TradeRow {
  id: string;
  symbol: string;
  asset_class: "stock" | "crypto";
  quantity: number;
  entry_price: number;
  exit_price: number;
  entry_at: number;
  exit_at: number;
  realized_pnl: number;
  realized_pnl_percent: number;
  fees: number;
  holding_period_hours: number;
  entry_note: string | null;
  exit_note: string | null;
}

export function toTrade(row: TradeRow): Trade {
  return {
    id: row.id,
    symbol: row.symbol,
    assetClass: row.asset_class,
    quantity: row.quantity,
    entryPrice: row.entry_price,
    exitPrice: row.exit_price,
    entryAt: row.entry_at,
    exitAt: row.exit_at,
    realizedPnl: row.realized_pnl,
    realizedPnlPercent: row.realized_pnl_percent,
    fees: row.fees,
    holdingPeriodHours: row.holding_period_hours,
    entryNote: row.entry_note,
    exitNote: row.exit_note,
  };
}

export function listTradeRows(limit = 500): TradeRow[] {
  return getDb().prepare("SELECT * FROM trades ORDER BY exit_at DESC LIMIT ?").all(limit) as unknown as TradeRow[];
}

export function listTrades(limit = 500): Trade[] {
  return listTradeRows(limit).map(toTrade);
}
