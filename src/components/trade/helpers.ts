/**
 * Small client-side facts the trading views need. The symbol rule mirrors
 * `src/lib/market/symbols.ts`, which is server-side — a client bundle must not
 * import it, and the rule itself is one line (CONTRACTS §2).
 */

import type { AssetClass, OrderType } from "@/lib/types";

/** Crypto iff the symbol ends in `-USD`. Everything else is a stock or ETF. */
export function isCryptoSymbol(symbol: string): boolean {
  return symbol.trim().toUpperCase().endsWith("-USD");
}

export function assetClassOf(symbol: string): AssetClass {
  return isCryptoSymbol(symbol) ? "crypto" : "stock";
}

export function needsLimitPrice(type: OrderType): boolean {
  return type === "limit" || type === "stop_limit";
}

export function needsStopPrice(type: OrderType): boolean {
  return type === "stop" || type === "stop_limit";
}

export const ORDER_TYPE_LABELS: Record<OrderType, string> = {
  market: "Market",
  limit: "Limit",
  stop: "Stop",
  stop_limit: "Stop limit",
};

/** The glossary key that explains each order type, for `<Explain>`. */
export const ORDER_TYPE_TERMS: Record<OrderType, string> = {
  market: "market-order",
  limit: "limit-order",
  stop: "stop-order",
  stop_limit: "stop-limit-order",
};

/** Route to an instrument's research view. */
export function instrumentHref(symbol: string): string {
  return `/markets/${encodeURIComponent(symbol)}`;
}

/** Route into the ticket, pre-filled. */
export function tradeHref(symbol: string, side?: "buy" | "sell"): string {
  const params = new URLSearchParams({ symbol });
  if (side) params.set("side", side);
  return `/trade?${params.toString()}`;
}
