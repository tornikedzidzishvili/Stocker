/**
 * Catch-up fills for queued market orders whose session closed while the
 * app wasn't running to evaluate them.
 *
 * A stock market order placed pre-market queues as `pending` (see
 * `validate.ts`/`orders.ts`), and is meant to fill the moment the session
 * opens. The background worker (`worker.ts`, started by
 * `src/instrumentation.ts`) normally handles that: it ticks server-side, so
 * the fill happens with no browser open. But the worker only runs while the
 * server does — close the terminal or shut the machine down, and a session
 * can open and close with nothing evaluating the order.
 *
 * That gap is what this file covers. Until it existed, such an order was
 * silently expired the next time `tick()` ran, which taught the trader the
 * false lesson that the market rejected their order when in truth nothing
 * was watching. A real broker fills a market-on-open order whether or not
 * you're logged in.
 *
 * Scope, deliberately narrow (see `matching.ts` for where this plugs in):
 * ONLY plain `market` orders catch up, at that specific session's opening
 * price from historical daily candles. A market order has unambiguous
 * intent ("buy at the open") and, being still `pending` past its session's
 * close, is unconditionally proof it was never evaluated while the market
 * was open — if it had been, it would already be `filled` (a market order
 * can never rest through an open session). Limit/stop/stop-limit orders
 * don't get this: honestly answering "would this have triggered" requires
 * replaying the session's price path (order of touches, whether a
 * stop-limit's trigger and limit conditions held *simultaneously*), which
 * a single day's OHLC candle cannot tell you. A narrow, correct behavior
 * beats a broad, guessy one — those still just expire.
 */

import type { Candle } from "@/lib/types";
import { getCandles } from "@/lib/market";
import { etDateString } from "./snapshot";

/** One day's grace after a missed session's close before giving up and
 *  expiring instead. This directly covers the reported bug (order queued
 *  pre-open, discovered the *next* day) without reaching further back —
 *  an order that's been silently pending across several missed sessions is
 *  stale enough that filling it "now" at some week-old open price would
 *  inject P&L into the equity curve for a decision the trader has long
 *  since moved past, which is worse than letting it expire. */
export const CATCHUP_GRACE_MS = 24 * 60 * 60 * 1000;

export interface CatchupCandidate {
  symbol: string;
  /** Epoch ms of the session open this order was queued for. */
  targetOpenMs: number;
}

function key(symbol: string, targetOpenMs: number): string {
  return `${symbol}:${etDateString(targetOpenMs)}`;
}

/**
 * Resolves the opening price for each (symbol, session) pair from real
 * historical daily candles — never invents one. A pair that can't be
 * resolved (network failure, no candle for that date) maps to `null`, and
 * the caller must leave that order pending with an explanation rather than
 * fill it or expire it; it gets a fresh chance on the next tick.
 */
export async function resolveSessionOpenPrices(
  candidates: CatchupCandidate[],
): Promise<Map<string, number | null>> {
  const results = new Map<string, number | null>();
  const symbolToDates = new Map<string, Set<string>>();

  for (const c of candidates) {
    const k = key(c.symbol, c.targetOpenMs);
    if (!results.has(k)) results.set(k, null);
    if (!symbolToDates.has(c.symbol)) symbolToDates.set(c.symbol, new Set());
    symbolToDates.get(c.symbol)!.add(etDateString(c.targetOpenMs));
  }

  await Promise.all(
    Array.from(symbolToDates.keys()).map(async (symbol) => {
      let candles: Candle[];
      try {
        // 1M/1d comfortably covers anything within the grace window above
        // (at most a couple of days back) with room to spare.
        candles = await getCandles(symbol, "1M", "1d");
      } catch {
        return; // every date for this symbol stays null — no guessing.
      }
      for (const candle of candles) {
        const k = `${symbol}:${etDateString(candle.time * 1000)}`;
        if (results.has(k)) results.set(k, candle.open);
      }
    }),
  );

  return results;
}

export function catchupKey(symbol: string, targetOpenMs: number): string {
  return key(symbol, targetOpenMs);
}
