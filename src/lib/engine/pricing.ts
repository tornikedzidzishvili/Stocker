/**
 * Cost model: turns a reference price into what the trader actually pays or
 * receives. Kept pure (no DB, no I/O) so it's trivial to unit-test.
 */

import type { AssetClass, OrderSide, OrderType, TradingSettings } from "@/lib/types";

/** Round to the cent — persisted money must never carry floating dust. */
export function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Round to 1e-8 — kills floating-point dust without truncating real
 * precision, for values that are NOT dollar amounts: per-unit prices
 * (`average_cost`, `average_fill_price`) and fractional quantities. A
 * $0.0000241 SHIB doesn't stop being priced in fractions of a cent just
 * because dollars are cent-denominated — `roundCents` on a per-unit value
 * rounds DOGE-and-cheaper assets to garbage (SHIB rounds clean to $0,
 * turning cost basis into a division-by-zero). Only *totals* (cash, fees,
 * notional, cost-basis sums, realized P&L) should ever go through
 * `roundCents`; round the product of price×quantity to cents, never the
 * per-unit price first.
 */
export function roundPrecise(value: number): number {
  return Math.round(value * 1e8) / 1e8;
}

export interface FillPriceResult {
  price: number;
  /** Dollar slippage vs the reference price, already reflected in `price`. */
  slippage: number;
}

/**
 * Market-style fills (market orders, and stop orders once triggered) move
 * against the trader on stocks only — crypto has no slippage model, just its
 * flat fee. Limit/stop-limit fills happen at the resting price, so callers
 * should not route those through this function.
 */
export function computeMarketFillPrice(
  referencePrice: number,
  side: OrderSide,
  assetClass: AssetClass,
  quantity: number,
  settings: TradingSettings,
): FillPriceResult {
  if (assetClass === "crypto") return { price: referencePrice, slippage: 0 };

  const sign = side === "buy" ? 1 : -1;
  const price = referencePrice * (1 + (sign * settings.slippagePercent) / 100);
  const slippage = Math.abs(price - referencePrice) * quantity;
  return { price, slippage: roundCents(slippage) };
}

/** Fee for one fill, given the notional it trades at. */
export function computeFees(
  notional: number,
  assetClass: AssetClass,
  settings: TradingSettings,
): number {
  if (assetClass === "crypto") return roundCents(notional * (settings.cryptoFeePercent / 100));
  return roundCents(settings.stockCommission);
}

/**
 * Fill price for a given order type at the current reference price. Limit
 * and stop-limit orders fill at their resting price (never worse); market
 * orders and triggered stop orders get the slippage model.
 */
export function resolveFillPrice(
  orderType: OrderType,
  referencePrice: number,
  limitPrice: number | null,
  side: OrderSide,
  assetClass: AssetClass,
  quantity: number,
  settings: TradingSettings,
): FillPriceResult {
  if (orderType === "limit" || orderType === "stop_limit") {
    if (limitPrice == null) throw new Error("Limit price missing for limit-style order");
    return { price: limitPrice, slippage: 0 };
  }
  // market, or a plain stop that has just triggered (behaves like a market order)
  return computeMarketFillPrice(referencePrice, side, assetClass, quantity, settings);
}
