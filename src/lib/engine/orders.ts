/**
 * Order placement, cancellation and listing. Placement fetches a live quote
 * (async, outside any transaction) to validate, then does every DB write
 * inside one `transaction()` — including a fresh re-check of buying power /
 * held quantity, since the earlier `await` gave another request a chance to
 * run in between.
 */

import { getDb, newId, transaction } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import type { Fill, Order, OrderStatus, PlaceOrderInput } from "@/lib/types";
import type { OrderRow } from "./types";
import { buildOrderContext } from "./validate";
import { resolveFillPrice, roundCents } from "./pricing";
import { executeFill } from "./fills";
import { buyingPower, getAccountRow, reserveCash, releaseRemainingReservation, pendingSellQuantity } from "./ledger";
import { getPositionRow } from "./positions";
import { ValidationError } from "./errors";

export function toOrder(row: OrderRow): Order {
  return {
    id: row.id,
    symbol: row.symbol,
    assetClass: row.asset_class,
    side: row.side,
    type: row.type,
    timeInForce: row.time_in_force,
    quantity: row.quantity,
    limitPrice: row.limit_price,
    stopPrice: row.stop_price,
    status: row.status,
    filledQuantity: row.filled_quantity,
    averageFillPrice: row.average_fill_price,
    fees: row.fees,
    statusReason: row.status_reason,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listOrders(status?: OrderStatus, limit = 200): Order[] {
  const db = getDb();
  const rows = status
    ? (db.prepare("SELECT * FROM orders WHERE status = ? ORDER BY created_at DESC LIMIT ?").all(status, limit) as unknown as OrderRow[])
    : (db.prepare("SELECT * FROM orders ORDER BY created_at DESC LIMIT ?").all(limit) as unknown as OrderRow[]);
  return rows.map(toOrder);
}

export async function placeOrder(input: PlaceOrderInput): Promise<{ order: Order; fills: Fill[] }> {
  const settings = getSettings();
  const now = Date.now();
  const context = await buildOrderContext(getDb(), input, settings, now);

  if (context.errors.length > 0 || !context.quote) {
    throw new ValidationError(context.errors[0] ?? "Order could not be validated");
  }
  const assetClass = context.assetClass;
  const quantity = context.quantity;
  const symbolName = context.quote.name;
  const orderId = newId("ord");
  const fills: Fill[] = [];
  const timeInForce = input.timeInForce ?? "day";

  const finalRow = transaction((db) => {
    // Re-verify the money-critical checks against fresh state — closes the
    // race opened by the `await` inside buildOrderContext above.
    if (input.side === "buy") {
      const power = buyingPower(getAccountRow(db));
      const worstCost = roundCents(context.estimatedPrice * quantity + context.estimatedFees);
      if (worstCost > power + 1e-6) {
        throw new ValidationError(
          `Insufficient buying power — this order costs about $${worstCost.toFixed(2)} but only $${power.toFixed(2)} is available`,
        );
      }
    } else {
      const owned = getPositionRow(db, input.symbol)?.quantity ?? 0;
      const committed = pendingSellQuantity(db, input.symbol);
      const available = owned - committed;
      if (quantity > available + 1e-6) {
        throw new ValidationError(`You only hold ${available} ${input.symbol} available to sell`);
      }
    }

    db.prepare(
      `INSERT INTO orders
         (id, symbol, asset_class, side, type, time_in_force, quantity, limit_price, stop_price,
          status, filled_quantity, average_fill_price, fees, status_reason, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, NULL, 0, NULL, ?, ?, ?)`,
    ).run(
      orderId,
      input.symbol,
      assetClass,
      input.side,
      input.type,
      timeInForce,
      quantity,
      input.limitPrice ?? null,
      input.stopPrice ?? null,
      input.note ?? null,
      now,
      now,
    );

    // Rationale becomes a journal entry so the trader can review *why* they
    // traded later, not just the outcome (this is a learning feature, not
    // bookkeeping — see CONTRACTS.md section 7).
    if (input.note && input.note.trim().length > 0) {
      db.prepare(
        `INSERT INTO journal (id, symbol, order_id, title, body, tags, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, '[]', ?, ?)`,
      ).run(
        newId("jrn"),
        input.symbol,
        orderId,
        `${input.side === "buy" ? "Bought" : "Sold"} ${quantity} ${input.symbol}`,
        input.note.trim(),
        now,
        now,
      );
    }

    if (!context.willQueue) {
      const { price, slippage } = resolveFillPrice(
        input.type,
        context.referencePrice,
        input.limitPrice ?? null,
        input.side,
        assetClass,
        quantity,
        settings,
      );
      const orderRow = db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId) as unknown as OrderRow;
      const { fill } = executeFill(db, orderRow, symbolName, quantity, price, slippage, settings, now);
      fills.push(fill);
    } else if (input.side === "buy") {
      const reserveAmount = roundCents(context.estimatedPrice * quantity + context.estimatedFees);
      reserveCash(db, orderId, reserveAmount, `Reserved for order ${orderId} (${input.symbol})`, now);
    }

    return db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId) as unknown as OrderRow;
  });

  return { order: toOrder(finalRow), fills };
}

export function cancelOrder(id: string): Order {
  const now = Date.now();
  return transaction((db) => {
    const row = db.prepare("SELECT * FROM orders WHERE id = ?").get(id) as unknown as OrderRow | undefined;
    if (!row) throw new ValidationError(`Order ${id} not found`);
    if (row.status !== "pending") throw new ValidationError(`Order ${id} is already ${row.status} and can't be cancelled`);

    db.prepare("UPDATE orders SET status = 'cancelled', status_reason = ?, updated_at = ? WHERE id = ?").run(
      "Cancelled by trader",
      now,
      id,
    );
    if (row.side === "buy") releaseRemainingReservation(db, id, now);

    const updated = db.prepare("SELECT * FROM orders WHERE id = ?").get(id) as unknown as OrderRow;
    return toOrder(updated);
  });
}
