/**
 * Symbol convention — the single source of truth every other module calls
 * into. Stocker symbols: stocks/ETFs are the bare ticker ("AAPL"), crypto is
 * "<BASE>-USD" ("BTC-USD"). `assetClass` is derived from that suffix alone.
 */

import type { AssetClass } from "@/lib/types";

export interface ParsedSymbol {
  /** Canonical Stocker symbol, upper-cased. */
  symbol: string;
  assetClass: AssetClass;
  /** Crypto only: the base asset, e.g. "BTC" from "BTC-USD". */
  base?: string;
}

/** `assetClass` is "crypto" iff the symbol ends in "-USD". */
export function parseSymbol(symbol: string): ParsedSymbol {
  const upper = symbol.trim().toUpperCase();
  if (upper.endsWith("-USD")) {
    return { symbol: upper, assetClass: "crypto", base: upper.slice(0, -4) };
  }
  return { symbol: upper, assetClass: "stock" };
}

/** Stocker symbol -> Yahoo Finance symbol. Identical for both asset classes. */
export function toYahooSymbol(symbol: string): string {
  return parseSymbol(symbol).symbol;
}

/**
 * Stocker crypto symbol -> Binance pair, e.g. "BTC-USD" -> "BTCUSDT".
 * Returns null for stocks — Binance has no equity data.
 */
export function toBinanceSymbol(symbol: string): string | null {
  const parsed = parseSymbol(symbol);
  if (parsed.assetClass !== "crypto" || !parsed.base) return null;
  return `${parsed.base}USDT`;
}

/** Binance pair -> Stocker symbol, e.g. "BTCUSDT" -> "BTC-USD". Assumes a USDT quote. */
export function fromBinanceSymbol(pair: string): string {
  const upper = pair.trim().toUpperCase();
  const base = upper.endsWith("USDT") ? upper.slice(0, -4) : upper;
  return `${base}-USD`;
}
