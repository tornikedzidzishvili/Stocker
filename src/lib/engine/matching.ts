/**
 * `POST /api/engine/tick` — evaluates every pending order against a fresh
 * quote: fills limits when price crosses, triggers stops, fills queued
 * market orders once the session opens, and expires day/gtc orders that
 * ran out of time. One quote fetch (async, outside the transaction), then
 * every mutation happens inside a single `transaction()` so a concurrent
 * tick call can't interleave with this one mid-order.
 */

import { getDb, transaction } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { getQuotes } from "@/lib/market";
import { getMarketState, nextClose } from "@/lib/market/hours";
import type { Order, Quote } from "@/lib/types";
import type { OrderRow, TickResult } from "./types";
import { resolveFillPrice } from "./pricing";
import { executeFill } from "./fills";
import { releaseRemainingReservation } from "./ledger";
import { listPositionRows } from "./positions";
import { writeEquitySnapshotSync } from "./snapshot";
import { toOrder } from "./orders";

const GTC_CAP_MS = 90 * 24 * 60 * 60 * 1000;
const CRYPTO_DAY_MS = 24 * 60 * 60 * 1000;

function expire(db: ReturnType<typeof getDb>, order: OrderRow, reason: string, now: number): OrderRow {
  db.prepare("UPDATE orders SET status = 'expired', status_reason = ?, updated_at = ? WHERE id = ?").run(
    reason,
    now,
    order.id,
  );
  if (order.side === "buy") releaseRemainingReservation(db, order.id, now);
  return db.prepare("SELECT * FROM orders WHERE id = ?").get(order.id) as unknown as OrderRow;
}

export async function tick(): Promise<TickResult> {
  const settings = getSettings();
  const now = Date.now();
  const db = getDb();

  const pending = db.prepare("SELECT * FROM orders WHERE status = 'pending'").all() as unknown as OrderRow[];
  const positionSymbols = listPositionRows(db).map((p) => p.symbol);
  const symbols = Array.from(new Set([...pending.map((o) => o.symbol), ...positionSymbols]));

  let quotes: Quote[] = [];
  if (symbols.length > 0) {
    try {
      quotes = await getQuotes(symbols);
    } catch {
      quotes = []; // Nothing fills this tick, but expiry/snapshot still run below.
    }
  }
  const quoteMap = new Map(quotes.map((q) => [q.symbol, q]));
  const priceMap = new Map(quotes.map((q) => [q.symbol, q.price]));
  const stockMarketState = getMarketState("stock", new Date(now));

  const filled: Order[] = [];
  const expired: Order[] = [];

  transaction((db) => {
    for (const order of pending) {
      const quote = quoteMap.get(order.symbol);
      const marketOpenForThis = order.asset_class === "crypto" ? true : stockMarketState === "open";

      // --- expiry ------------------------------------------------------
      if (order.time_in_force === "gtc") {
        if (now - order.created_at > GTC_CAP_MS) {
          expired.push(toOrder(expire(db, order, "Good-till-cancelled order hit the 90-day cap", now)));
          continue;
        }
      } else if (order.asset_class === "stock") {
        // "Day" expires at the close of the session it was placed for.
        // nextClose() throws if it can't find a trading day within its
        // search horizon — practically unreachable, but don't let it take
        // the whole tick's fills down with it if the holiday table goes stale.
        let closeTs: number | null = null;
        try {
          closeTs = nextClose(new Date(order.created_at));
        } catch {
          closeTs = null;
        }
        if (closeTs != null && now >= closeTs) {
          expired.push(toOrder(expire(db, order, "Day order expired at session close", now)));
          continue;
        }
      } else if (now - order.created_at > CRYPTO_DAY_MS) {
        // Crypto has no session close; "day" falls back to 24h from placement.
        expired.push(toOrder(expire(db, order, "Day order expired 24h after being placed", now)));
        continue;
      }

      if (!quote || !marketOpenForThis) continue; // nothing to evaluate this tick

      const remaining = order.quantity - order.filled_quantity;
      if (remaining <= 0) continue;

      if (order.type === "market") {
        const { price, slippage } = resolveFillPrice(
          "market",
          quote.price,
          null,
          order.side,
          order.asset_class,
          remaining,
          settings,
        );
        const { order: updated } = executeFill(db, order, quote.name, remaining, price, slippage, settings, now);
        filled.push(toOrder(updated));
        continue;
      }

      if (order.type === "limit") {
        const crosses = order.side === "buy" ? quote.price <= order.limit_price! : quote.price >= order.limit_price!;
        if (crosses) {
          const { order: updated } = executeFill(db, order, quote.name, remaining, order.limit_price!, 0, settings, now);
          filled.push(toOrder(updated));
        }
        continue;
      }

      if (order.type === "stop") {
        const triggered = order.side === "buy" ? quote.price >= order.stop_price! : quote.price <= order.stop_price!;
        if (triggered) {
          const { price, slippage } = resolveFillPrice(
            "market",
            quote.price,
            null,
            order.side,
            order.asset_class,
            remaining,
            settings,
          );
          const { order: updated } = executeFill(db, order, quote.name, remaining, price, slippage, settings, now);
          filled.push(toOrder(updated));
        }
        continue;
      }

      // stop_limit: only fills the tick both the trigger and the limit
      // condition hold simultaneously — see validate.ts's isImmediatelyTriggerable
      // for the same simplification applied at placement time.
      const triggered = order.side === "buy" ? quote.price >= order.stop_price! : quote.price <= order.stop_price!;
      const limitOk = order.side === "buy" ? quote.price <= order.limit_price! : quote.price >= order.limit_price!;
      if (triggered && limitOk) {
        const { order: updated } = executeFill(db, order, quote.name, remaining, order.limit_price!, 0, settings, now);
        filled.push(toOrder(updated));
      }
    }

    writeEquitySnapshotSync(db, priceMap, now);
  });

  return { filled, expired };
}
