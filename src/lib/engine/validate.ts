/**
 * Order validation shared by `POST /api/orders` and `POST /api/orders/preview`
 * so the two can never disagree about whether an order is acceptable.
 *
 * Business-rule checks only — request shape (types, required fields on the
 * wire) is zod's job in the route handlers.
 */

import type { DatabaseSync } from "node:sqlite";
import { getQuote } from "@/lib/market";
import { parseSymbol } from "@/lib/market/symbols";
import { getMarketState } from "@/lib/market/hours";
import type { AssetClass, MarketState, OrderSide, OrderType, PlaceOrderInput, Quote, TradingSettings } from "@/lib/types";
import { buyingPower, getAccountRow, pendingSellQuantity } from "./ledger";
import { getPositionRow } from "./positions";
import { computeFees, roundCents } from "./pricing";

export interface OrderContext {
  errors: string[];
  warnings: string[];
  quote: Quote | null;
  assetClass: AssetClass;
  /** Resolved quantity (from notional if that's what was supplied). 0 if unresolvable. */
  quantity: number;
  referencePrice: number;
  marketState: MarketState;
  /** True when the order must rest rather than fill on the spot. */
  willQueue: boolean;
  /** Best-effort estimate of what this order will cost/return, incl. fees. */
  estimatedPrice: number;
  estimatedFees: number;
  /** Signed: positive cash out for a buy, positive cash in for a sell. */
  estimatedNotional: number;
}

function isImmediatelyTriggerable(
  type: OrderType,
  side: OrderSide,
  referencePrice: number,
  limitPrice: number | null,
  stopPrice: number | null,
): boolean {
  if (type === "market") return true;
  if (type === "limit") {
    return limitPrice == null ? false : side === "buy" ? referencePrice <= limitPrice : referencePrice >= limitPrice;
  }
  if (type === "stop") {
    return stopPrice == null ? false : side === "buy" ? referencePrice >= stopPrice : referencePrice <= stopPrice;
  }
  // stop_limit needs both the stop trigger and the limit condition satisfied at once.
  if (stopPrice == null || limitPrice == null) return false;
  const triggered = side === "buy" ? referencePrice >= stopPrice : referencePrice <= stopPrice;
  const limitOk = side === "buy" ? referencePrice <= limitPrice : referencePrice >= limitPrice;
  return triggered && limitOk;
}

export async function buildOrderContext(
  db: DatabaseSync,
  input: PlaceOrderInput,
  settings: TradingSettings,
  now: number,
  excludeOrderId?: string,
): Promise<OrderContext> {
  const errors: string[] = [];
  const warnings: string[] = [];

  // parseSymbol never throws (unrecognized suffixes fall back to "stock"),
  // so an actually-unknown symbol only surfaces once the quote fetch fails.
  const assetClass: AssetClass = parseSymbol(input.symbol).assetClass;

  let quote: Quote | null = null;
  try {
    quote = await getQuote(input.symbol);
  } catch {
    errors.push(`Unknown symbol "${input.symbol}"`);
  }
  const referencePrice = quote?.price ?? 0;

  // --- quantity resolution -------------------------------------------------
  const hasQuantity = input.quantity != null;
  const hasNotional = input.notional != null;
  let quantity = 0;
  if (hasQuantity && hasNotional) {
    errors.push("Provide either a quantity or a dollar amount, not both");
  } else if (!hasQuantity && !hasNotional) {
    errors.push("Provide a quantity or a dollar amount");
  } else if (hasNotional) {
    if (input.side === "sell") {
      errors.push("Dollar-amount orders are only supported for buys — specify a quantity to sell");
    } else if (referencePrice > 0) {
      quantity = input.notional! / referencePrice;
      if (assetClass === "stock" && !settings.allowFractionalStocks) {
        quantity = Math.floor(quantity);
        if (quantity <= 0) errors.push("That dollar amount isn't enough to buy a whole share at the current price");
      }
    }
  } else {
    quantity = input.quantity!;
    if (quantity <= 0) {
      errors.push("Quantity must be positive");
    } else if (assetClass === "stock" && !settings.allowFractionalStocks && !Number.isInteger(quantity)) {
      errors.push("Fractional shares aren't enabled — use a whole number of shares");
    }
  }
  if (quantity < 0) quantity = 0;

  // --- price fields ----------------------------------------------------------
  const limitPrice = input.limitPrice ?? null;
  const stopPrice = input.stopPrice ?? null;
  const needsLimit = input.type === "limit" || input.type === "stop_limit";
  const needsStop = input.type === "stop" || input.type === "stop_limit";
  if (needsLimit && (limitPrice == null || limitPrice <= 0)) {
    errors.push(`A limit price is required for a ${input.type.replace("_", " ")} order`);
  }
  if (needsStop && (stopPrice == null || stopPrice <= 0)) {
    errors.push(`A stop price is required for a ${input.type.replace("_", " ")} order`);
  }
  if (needsStop && stopPrice != null && stopPrice > 0 && referencePrice > 0) {
    if (input.side === "buy" && stopPrice <= referencePrice) {
      errors.push(`Buy-stop price must be above the current price ($${referencePrice.toFixed(2)})`);
    }
    if (input.side === "sell" && stopPrice >= referencePrice) {
      errors.push(`Sell-stop price must be below the current price ($${referencePrice.toFixed(2)})`);
    }
  }
  if (input.type === "limit" && limitPrice != null && referencePrice > 0) {
    if (input.side === "buy" && limitPrice > referencePrice) {
      warnings.push("This buy limit is above the current price, so it will fill right away like a market order");
    }
    if (input.side === "sell" && limitPrice < referencePrice) {
      warnings.push("This sell limit is below the current price, so it will fill right away like a market order");
    }
  }

  // --- session / queueing ------------------------------------------------
  const marketState: MarketState = assetClass === "crypto" ? "open" : getMarketState("stock", new Date(now));
  let willQueue = false;
  if (assetClass === "stock") {
    if (input.type === "market") {
      willQueue = marketState !== "open" && settings.enforceMarketHours;
    } else {
      const triggerable = marketState === "open" && isImmediatelyTriggerable(input.type, input.side, referencePrice, limitPrice, stopPrice);
      willQueue = !triggerable;
    }
  } else if (assetClass === "crypto" && input.type !== "market") {
    willQueue = !isImmediatelyTriggerable(input.type, input.side, referencePrice, limitPrice, stopPrice);
  }

  // --- cash / position checks ---------------------------------------------
  let estimatedPrice = 0;
  let estimatedFees = 0;
  let estimatedNotional = 0;
  if (errors.length === 0 && quantity > 0 && referencePrice > 0 && assetClass) {
    if (input.side === "buy") {
      // Worst-case reference price for anything that isn't filling immediately.
      if (input.type === "limit" || input.type === "stop_limit") estimatedPrice = limitPrice!;
      else if (input.type === "stop") {
        estimatedPrice = assetClass === "stock" ? stopPrice! * (1 + settings.slippagePercent / 100) : stopPrice!;
      } else if (!willQueue) {
        estimatedPrice = assetClass === "stock" ? referencePrice * (1 + settings.slippagePercent / 100) : referencePrice;
      } else {
        estimatedPrice = assetClass === "stock" ? referencePrice * (1 + settings.slippagePercent / 100) : referencePrice;
      }
      estimatedNotional = roundCents(estimatedPrice * quantity);
      estimatedFees = computeFees(estimatedNotional, assetClass, settings);
      const totalCost = roundCents(estimatedNotional + estimatedFees);
      const power = buyingPower(getAccountRow(db));
      if (totalCost > power + 1e-6) {
        errors.push(
          `Insufficient buying power — this order costs about $${totalCost.toFixed(2)} but only $${power.toFixed(2)} is available`,
        );
      }
    } else {
      const owned = getPositionRow(db, input.symbol)?.quantity ?? 0;
      const committed = pendingSellQuantity(db, input.symbol, excludeOrderId);
      const available = owned - committed;
      if (quantity > available + 1e-6) {
        errors.push(
          committed > 0
            ? `You hold ${owned} ${input.symbol} but ${committed} is already committed to other pending sell orders (${available} available)`
            : `You only hold ${owned} ${input.symbol}, not enough to sell ${quantity}`,
        );
      }
      estimatedPrice = input.type === "limit" || input.type === "stop_limit" ? limitPrice! : referencePrice;
      estimatedNotional = roundCents(estimatedPrice * quantity);
      estimatedFees = computeFees(estimatedNotional, assetClass, settings);
    }
  }

  return {
    errors,
    warnings,
    quote,
    assetClass,
    quantity,
    referencePrice,
    marketState,
    willQueue,
    estimatedPrice,
    estimatedFees,
    estimatedNotional,
  };
}
