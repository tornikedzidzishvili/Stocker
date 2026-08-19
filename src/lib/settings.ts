import { getDb } from "./db";
import type { TradingSettings } from "./types";

/**
 * Cost model defaults. Zero stock commission mirrors modern retail brokers,
 * while the crypto fee and market-order slippage keep the simulation honest
 * about the drag that real trading costs put on returns.
 */
export const DEFAULT_SETTINGS: TradingSettings = {
  stockCommission: 0,
  cryptoFeePercent: 0.1,
  slippagePercent: 0.03,
  enforceMarketHours: true,
  allowFractionalStocks: false,
  benchmarkSymbol: "SPY",
};

export function getSettings(): TradingSettings {
  const rows = getDb()
    .prepare("SELECT key, value FROM settings")
    .all() as Array<{ key: string; value: string }>;

  const stored: Record<string, unknown> = {};
  for (const { key, value } of rows) {
    try {
      stored[key] = JSON.parse(value);
    } catch {
      stored[key] = value;
    }
  }
  return { ...DEFAULT_SETTINGS, ...stored } as TradingSettings;
}

export function updateSettings(patch: Partial<TradingSettings>): TradingSettings {
  const db = getDb();
  const stmt = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  );
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    stmt.run(key, JSON.stringify(value));
  }
  return getSettings();
}
