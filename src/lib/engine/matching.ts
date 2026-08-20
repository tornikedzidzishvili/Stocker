/**
 * `POST /api/engine/tick` — evaluates every pending order against a fresh
 * quote: fills limits when price crosses, triggers stops, fills queued
 * market orders once the session opens, catches up a market order that
 * missed its whole session while the app wasn't running (see
 * `catchup.ts`), and expires day/gtc orders that genuinely ran out of
 * time. Quotes and catch-up prices are both fetched async, outside any
 * transaction; every mutation then happens inside a single `transaction()`
 * so a concurrent tick call can't interleave with this one mid-order.
 */

import { getDb, transaction } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { getQuotes } from "@/lib/market";
import { getMarketState, nextClose, nextOpen } from "@/lib/market/hours";
import type { Order, Quote } from "@/lib/types";
import type { OrderRow, TickResult } from "./types";
import { resolveFillPrice } from "./pricing";
import { executeFill } from "./fills";
import { releaseRemainingReservation } from "./ledger";
import { listPositionRows } from "./positions";
import { writeEquitySnapshotSync, etDateString } from "./snapshot";
import { toOrder } from "./orders";
import { CATCHUP_GRACE_MS, catchupKey, resolveSessionOpenPrices } from "./catchup";
import type { CatchupCandidate } from "./catchup";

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

/** Annotates a still-pending order without changing its status — used when a
 *  catch-up price couldn't be resolved yet, so the trader can see why. */
function annotatePending(db: ReturnType<typeof getDb>, order: OrderRow, reason: string, now: number): void {
  db.prepare("UPDATE orders SET status_reason = ?, updated_at = ? WHERE id = ?").run(reason, now, order.id);
}

/** Safe wrapper — `nextOpen`/`nextClose` throw if no trading day is found within their search horizon (practically unreachable, but don't let that take a tick down). */
function safeSessionBoundary(fn: (at: Date) => number, at: number): number | null {
  try {
    return fn(new Date(at));
  } catch {
    return null;
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __stockerTickInFlight: Promise<TickResult> | undefined;
}

/**
 * `tick()` has two callers now: `POST /api/engine/tick` (polled by the UI)
 * and the background worker's own interval (`worker.ts`). Both call this
 * exact function, so if one is already mid-tick when the other fires, the
 * second call doesn't start a fully independent second run — it just
 * awaits and returns the first one's result. That's not just an
 * optimization: the `pending` orders snapshot below is read *before* the
 * transaction, so two truly concurrent runs could each capture the same
 * order as pending and both try to fill it once their transactions run —
 * `transaction()` serializes the writes, but doesn't stop the second run
 * from acting on its own stale in-memory copy of a row the first run just
 * filled. This in-flight guard is what actually closes that race, for
 * every caller, in one place.
 *
 * @param at Evaluation instant, defaulting to real time. Exists purely so
 * tests can deterministically exercise the catch-up grace window (see
 * `catchup.ts`) without waiting real hours/days for a session to close —
 * `POST /api/engine/tick` and the worker always call this with no argument.
 */
export async function tick(at: number = Date.now()): Promise<TickResult> {
  if (globalThis.__stockerTickInFlight) return globalThis.__stockerTickInFlight;

  const run = runTickOnce(at);
  globalThis.__stockerTickInFlight = run;
  try {
    return await run;
  } finally {
    globalThis.__stockerTickInFlight = undefined;
  }
}

async function runTickOnce(at: number): Promise<TickResult> {
  const settings = getSettings();
  const now = at;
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

  // --- catch-up candidates: plain market orders whose session already
  // closed without ever being evaluated while open (see catchup.ts for why
  // that's an unambiguous signal for market orders specifically). Resolved
  // up front, async, so the transaction below stays fully synchronous.
  const catchupTargets = new Map<string, number>(); // orderId -> targetOpenMs
  const catchupCandidates: CatchupCandidate[] = [];
  for (const order of pending) {
    if (order.asset_class !== "stock" || order.type !== "market" || order.filled_quantity > 0) continue;
    const closeTs = safeSessionBoundary(nextClose, order.created_at);
    if (closeTs == null || now < closeTs) continue; // still within its own session, or unresolvable — handled normally below
    const openTs = safeSessionBoundary(nextOpen, order.created_at);
    if (openTs == null) continue;
    catchupTargets.set(order.id, openTs);
    catchupCandidates.push({ symbol: order.symbol, targetOpenMs: openTs });
  }
  const catchupPrices = catchupCandidates.length > 0 ? await resolveSessionOpenPrices(catchupCandidates) : new Map<string, number | null>();

  const filled: Order[] = [];
  const expired: Order[] = [];

  transaction((db) => {
    for (const order of pending) {
      const quote = quoteMap.get(order.symbol);
      const marketOpenForThis = order.asset_class === "crypto" ? true : stockMarketState === "open";

      // --- expiry / catch-up ---------------------------------------------
      if (order.time_in_force === "gtc") {
        if (now - order.created_at > GTC_CAP_MS) {
          expired.push(toOrder(expire(db, order, "Good-till-cancelled order hit the 90-day cap", now)));
          continue;
        }
      } else if (order.asset_class === "stock") {
        const closeTs = safeSessionBoundary(nextClose, order.created_at);
        if (closeTs != null && now >= closeTs) {
          const targetOpenMs = catchupTargets.get(order.id);
          if (targetOpenMs != null) {
            const sessionDate = etDateString(targetOpenMs);
            const withinGrace = now <= closeTs + CATCHUP_GRACE_MS;
            const resolvedPrice = catchupPrices.get(catchupKey(order.symbol, targetOpenMs));

            if (withinGrace && resolvedPrice != null) {
              const { price, slippage } = resolveFillPrice(
                "market",
                resolvedPrice,
                null,
                order.side,
                order.asset_class,
                order.quantity,
                settings,
              );
              const symbolName = quote?.name ?? order.symbol;
              const { order: updatedRaw } = executeFill(db, order, symbolName, order.quantity, price, slippage, settings, now);
              const reason = `Filled at the ${sessionDate} open — caught up when the app reopened after missing that session`;
              db.prepare("UPDATE orders SET status_reason = ? WHERE id = ?").run(reason, order.id);
              filled.push(toOrder({ ...updatedRaw, status_reason: reason }));
              continue;
            }
            if (withinGrace) {
              // Couldn't get a historical price yet — don't guess, don't expire. Try again next tick.
              annotatePending(
                db,
                order,
                `Missed the ${sessionDate} open while the app was closed — retrying once the historical price is available`,
                now,
              );
              continue;
            }
            // Past the grace window: too stale to honestly catch up (see catchup.ts).
            expired.push(
              toOrder(
                expire(
                  db,
                  order,
                  `Day order expired — missed the ${sessionDate} session and wasn't caught up in time`,
                  now,
                ),
              ),
            );
            continue;
          }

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
