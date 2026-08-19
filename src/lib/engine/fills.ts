/**
 * Executes one fill against an order: writes the `fills` row, updates the
 * order's running fill state, moves cash, updates the position, and
 * releases the matching slice of any cash reservation. Shared by immediate
 * execution at placement time and by `matching.ts` on tick.
 */

import type { DatabaseSync } from "node:sqlite";
import { newId } from "@/lib/db";
import type { Fill, TradingSettings } from "@/lib/types";
import type { OrderRow } from "./types";
import { computeFees, roundCents } from "./pricing";
import { moveCash, releaseReservationForFill } from "./ledger";
import { applyBuyFill, applySellFill } from "./positions";

/** Instrument name is denormalized onto `positions`; pass what we know. */
export function executeFill(
  db: DatabaseSync,
  order: OrderRow,
  symbolName: string,
  fillQuantity: number,
  fillPrice: number,
  slippage: number,
  settings: TradingSettings,
  now: number,
): { fill: Fill; order: OrderRow } {
  const notional = roundCents(fillPrice * fillQuantity);
  const fees = computeFees(notional, order.asset_class, settings);

  const fillId = newId("fil");
  db.prepare(
    `INSERT INTO fills (id, order_id, symbol, side, quantity, price, fees, slippage, filled_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(fillId, order.id, order.symbol, order.side, fillQuantity, fillPrice, fees, slippage, now);

  const newFilledQuantity = roundCents4(order.filled_quantity + fillQuantity);
  const priorNotional = (order.average_fill_price ?? 0) * order.filled_quantity;
  const newAverageFillPrice = (priorNotional + fillPrice * fillQuantity) / newFilledQuantity;
  const newFees = roundCents(order.fees + fees);
  const isComplete = newFilledQuantity >= order.quantity - 1e-6;
  const newStatus = isComplete ? "filled" : "pending";

  db.prepare(
    `UPDATE orders SET filled_quantity = ?, average_fill_price = ?, fees = ?, status = ?, updated_at = ?
     WHERE id = ?`,
  ).run(newFilledQuantity, roundCents(newAverageFillPrice), newFees, newStatus, now, order.id);

  if (order.side === "buy") {
    moveCash(db, -(notional + fees), "buy", order.id, `Buy ${fillQuantity} ${order.symbol} @ ${fillPrice}`, now);
    applyBuyFill(db, order.symbol, symbolName, order.asset_class, fillQuantity, fillPrice, fees, now, order.note);
    releaseReservationForFill(db, order.id, newFilledQuantity, order.quantity, now);
  } else {
    moveCash(db, notional - fees, "sell", order.id, `Sell ${fillQuantity} ${order.symbol} @ ${fillPrice}`, now);
    applySellFill(db, order.symbol, order.asset_class, fillQuantity, fillPrice, fees, now, order.note);
  }

  const updatedOrder = db.prepare("SELECT * FROM orders WHERE id = ?").get(order.id) as unknown as OrderRow;
  const fill: Fill = {
    id: fillId,
    orderId: order.id,
    symbol: order.symbol,
    side: order.side,
    quantity: fillQuantity,
    price: fillPrice,
    fees,
    slippage,
    filledAt: now,
  };
  return { fill, order: updatedOrder };
}

/** Quantities can be fractional (crypto); round to 1e-8 to kill float dust without truncating real precision. */
function roundCents4(value: number): number {
  return Math.round(value * 1e8) / 1e8;
}
