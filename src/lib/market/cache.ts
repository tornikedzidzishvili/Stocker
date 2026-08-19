/**
 * TTL caching for market data. Two layers: a `quote_cache` / `instrument_cache`
 * table in SQLite (survives restarts, shared across requests) and an
 * in-memory layer on top of it (avoids a DB round trip on every request and
 * coalesces concurrent identical fetches so a burst of requests for the
 * same symbol only hits the upstream once).
 *
 * On upstream failure every helper here serves the last cached value
 * instead of throwing, so a Yahoo/Binance hiccup degrades the UI rather
 * than breaking it. Only `getQuoteCached` marks the result `stale` — that's
 * the only shape in `@/lib/types` with a `stale` field.
 */

import { getDb } from "@/lib/db";
import type { AssetClass, CandleInterval, InstrumentProfile, Quote } from "@/lib/types";
import { getMarketState } from "./hours";

/* --------------------------- in-memory layer --------------------------- */

interface MemEntry<T> {
  value: T;
  fetchedAt: number;
}

const memStore = new Map<string, MemEntry<unknown>>();
// In-flight fetches keyed the same way as memStore, so concurrent callers
// for the same key share one upstream call instead of racing duplicates.
const inflight = new Map<string, Promise<unknown>>();

function memGet<T>(key: string): MemEntry<T> | undefined {
  return memStore.get(key) as MemEntry<T> | undefined;
}

function memSet<T>(key: string, value: T): void {
  memStore.set(key, { value, fetchedAt: Date.now() });
}

async function coalesce<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key);
  if (existing) return existing as Promise<T>;
  const promise = fn().finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise;
}

/* ------------------------------ quote_cache ----------------------------- */

const QUOTE_TTL_OPEN_MS = 15_000;
const QUOTE_TTL_CLOSED_MS = 10 * 60_000;

function readQuoteRow(symbol: string): MemEntry<Quote> | undefined {
  const row = getDb()
    .prepare("SELECT payload, fetched_at FROM quote_cache WHERE symbol = ?")
    .get(symbol) as { payload: string; fetched_at: number } | undefined;
  if (!row) return undefined;
  try {
    return { value: JSON.parse(row.payload) as Quote, fetchedAt: row.fetched_at };
  } catch {
    return undefined;
  }
}

function writeQuoteRow(symbol: string, quote: Quote): void {
  getDb()
    .prepare(
      `INSERT INTO quote_cache (symbol, payload, fetched_at) VALUES (?, ?, ?)
       ON CONFLICT(symbol) DO UPDATE SET payload = excluded.payload, fetched_at = excluded.fetched_at`,
    )
    .run(symbol, JSON.stringify(quote), Date.now());
}

/**
 * Fetches a quote through the cache. Fresh-enough cache hits (memory first,
 * then the DB) return immediately; otherwise `fetcher` runs and its result
 * is persisted to both layers. On fetch failure, serves the cached value
 * (however old) with `stale: true`; rethrows only when nothing is cached.
 */
export async function getQuoteCached(
  symbol: string,
  assetClass: AssetClass,
  fetcher: () => Promise<Quote>,
): Promise<Quote> {
  const key = `quote:${symbol}`;
  const ttl = getMarketState(assetClass) === "open" ? QUOTE_TTL_OPEN_MS : QUOTE_TTL_CLOSED_MS;

  const cached = memGet<Quote>(key) ?? readQuoteRow(symbol);
  if (cached && Date.now() - cached.fetchedAt < ttl) return cached.value;

  return coalesce(key, async () => {
    try {
      const fresh = await fetcher();
      memSet(key, fresh);
      writeQuoteRow(symbol, fresh);
      return fresh;
    } catch (err) {
      if (cached) return { ...cached.value, stale: true };
      throw err;
    }
  });
}

/* --------------------------- instrument_cache --------------------------- */

const PROFILE_TTL_MS = 24 * 60 * 60_000; // fundamentals move slowly

function readProfileRow(symbol: string): MemEntry<InstrumentProfile> | undefined {
  const row = getDb()
    .prepare("SELECT payload, fetched_at FROM instrument_cache WHERE symbol = ?")
    .get(symbol) as { payload: string | null; fetched_at: number } | undefined;
  if (!row?.payload) return undefined;
  try {
    return { value: JSON.parse(row.payload) as InstrumentProfile, fetchedAt: row.fetched_at };
  } catch {
    return undefined;
  }
}

function writeProfileRow(symbol: string, profile: InstrumentProfile): void {
  getDb()
    .prepare(
      `INSERT INTO instrument_cache (symbol, name, asset_class, exchange, currency, sector, payload, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(symbol) DO UPDATE SET
         name = excluded.name, asset_class = excluded.asset_class, sector = excluded.sector,
         payload = excluded.payload, fetched_at = excluded.fetched_at`,
    )
    .run(
      symbol,
      profile.name,
      profile.assetClass,
      null,
      null,
      profile.sector ?? null,
      JSON.stringify(profile),
      Date.now(),
    );
}

/** Fetches an instrument profile through the 24h cache. Same stale-serve-on-failure behavior as quotes, minus the `stale` flag (the shape has none). */
export async function getProfileCached(
  symbol: string,
  fetcher: () => Promise<InstrumentProfile>,
): Promise<InstrumentProfile> {
  const key = `profile:${symbol}`;
  const cached = memGet<InstrumentProfile>(key) ?? readProfileRow(symbol);
  if (cached && Date.now() - cached.fetchedAt < PROFILE_TTL_MS) return cached.value;

  return coalesce(key, async () => {
    try {
      const fresh = await fetcher();
      memSet(key, fresh);
      writeProfileRow(symbol, fresh);
      return fresh;
    } catch (err) {
      if (cached) return cached.value;
      throw err;
    }
  });
}

/* ------------------------------ candle cache ----------------------------- */
// Candles have no DB table (none was defined in the shared schema) — memory
// only, which is fine since they're derived data, not portfolio state.

const CANDLE_TTL_INTRADAY_MS = 60_000;
const CANDLE_TTL_DAILY_MS = 60 * 60_000;

function candleTtl(interval: CandleInterval): number {
  return interval === "1d" || interval === "1wk" ? CANDLE_TTL_DAILY_MS : CANDLE_TTL_INTRADAY_MS;
}

export async function getCandlesCached<T>(
  cacheKey: string,
  interval: CandleInterval,
  fetcher: () => Promise<T>,
): Promise<T> {
  const key = `candles:${cacheKey}`;
  const ttl = candleTtl(interval);
  const cached = memGet<T>(key);
  if (cached && Date.now() - cached.fetchedAt < ttl) return cached.value;

  return coalesce(key, async () => {
    try {
      const fresh = await fetcher();
      memSet(key, fresh);
      return fresh;
    } catch (err) {
      if (cached) return cached.value;
      throw err;
    }
  });
}
