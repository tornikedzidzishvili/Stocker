/**
 * Background tick worker — the actual fix for "the market opened and
 * nothing happened." Without this, `tick()` only ever ran when a browser
 * tab polled `POST /api/engine/tick`, so an order queued for the open
 * silently missed it if nobody had the app open at 09:30 ET. This starts
 * a server-side interval on boot (via `src/instrumentation.ts`) that calls
 * the exact same `tick()` the HTTP route calls — one code path, two
 * callers — so orders fill whenever the Next server is running, tab or no
 * tab. Catch-up fill (`catchup.ts`) remains the fallback for the gap that's
 * still real: the server itself being down.
 */

import { tick } from "./matching";
import { getDb } from "@/lib/db";
import { getMarketState } from "@/lib/market/hours";
import type { MarketState } from "@/lib/types";

/**
 * ~45s: prompt enough that a market-on-open order fills close to the real
 * open (a real broker has execution lag too), infrequent enough not to
 * hammer Yahoo/Binance's free, unofficial, unauthenticated endpoints —
 * doubly so combined with the skip logic below, which avoids even that
 * much traffic when nothing could possibly have changed.
 */
const TICK_INTERVAL_MS = 45_000;

declare global {
  // eslint-disable-next-line no-var
  var __stockerWorkerTimer: ReturnType<typeof setInterval> | undefined;
  // eslint-disable-next-line no-var
  var __stockerWorkerLastStockState: MarketState | null | undefined;
}

function log(message: string): void {
  console.log(`[worker] ${message}`);
}

interface PendingSummary {
  count: number;
  hasCrypto: boolean;
}

function summarizePending(): PendingSummary {
  const rows = getDb().prepare("SELECT asset_class FROM orders WHERE status = 'pending'").all() as Array<{
    asset_class: string;
  }>;
  return { count: rows.length, hasCrypto: rows.some((r) => r.asset_class === "crypto") };
}

function hasAnyPosition(): boolean {
  return getDb().prepare("SELECT 1 FROM positions LIMIT 1").get() != null;
}

/**
 * Decides whether this cycle is worth a network round trip at all. Crypto
 * trades 24/7 so any crypto pending order always qualifies; a stock-only
 * pending set only qualifies while the market is open right now, or the
 * moment it *changes* state (open<->pre/post/closed) — a crossing is
 * exactly when a queued market order needs filling or a day order's
 * session has just closed, so it's also exactly when catch-up/expiry needs
 * to run. Holding steady in "closed" doesn't skip forever, either: the next
 * pre-market state change (or the market opening) fires it again well
 * inside the 24h catch-up grace window. Existing positions always tick, to
 * keep the equity curve reasonably current — that's one quote batch, not
 * one call per order, so it isn't the kind of traffic this guard exists to
 * avoid.
 */
function shouldTickNow(): boolean {
  const { count, hasCrypto } = summarizePending();
  if (count === 0) return hasAnyPosition();
  if (hasCrypto) return true;

  const state = getMarketState("stock", new Date());
  const previous = globalThis.__stockerWorkerLastStockState ?? null;
  const crossed = previous !== null && previous !== state;
  globalThis.__stockerWorkerLastStockState = state;
  return state === "open" || crossed || previous === null;
}

async function runTick(): Promise<void> {
  try {
    if (!shouldTickNow()) return;
    const result = await tick();
    if (result.filled.length > 0) {
      log(`filled ${result.filled.length} order(s): ${result.filled.map((o) => `${o.id} (${o.symbol})`).join(", ")}`);
    }
    if (result.expired.length > 0) {
      log(`expired ${result.expired.length} order(s): ${result.expired.map((o) => o.id).join(", ")}`);
    }
  } catch (err) {
    // An upstream outage (or anything else) mid-tick must not kill the
    // worker — log it and try again next interval. `tick()` itself already
    // survives a quote-fetch failure internally; this is the outer net for
    // anything that isn't caught there.
    log(`tick failed, will retry next interval: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/**
 * Starts the interval. Idempotent and hot-reload-safe: `register()` in
 * `instrumentation.ts` re-runs on every dev recompile, so this clears any
 * timer already parked on `globalThis` before starting a new one — two
 * concurrent tickers would be a real double-fill risk (see `matching.ts`'s
 * in-flight guard for the other half of that protection).
 */
export function startWorker(): void {
  if (process.env.STOCKER_WORKER === "0") {
    log("disabled via STOCKER_WORKER=0");
    return;
  }
  if (globalThis.__stockerWorkerTimer) {
    clearInterval(globalThis.__stockerWorkerTimer);
  }
  log(`starting background tick worker (interval ${TICK_INTERVAL_MS / 1000}s)`);
  globalThis.__stockerWorkerTimer = setInterval(runTick, TICK_INTERVAL_MS);
  // Kick one off immediately rather than waiting a full interval after boot.
  void runTick();
}
