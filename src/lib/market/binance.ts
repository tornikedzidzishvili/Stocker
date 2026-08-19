/**
 * Binance fetchers for crypto quotes/candles. Verified reachable from this
 * machine, but Binance is geo-blocked in some regions/hosts — every export
 * here throws on failure rather than swallowing it, so `index.ts` can catch
 * and fall back to Yahoo's `BTC-USD`-style chart endpoint, which mirrors
 * Binance data for major pairs.
 */

import { z } from "zod";
import type { Candle, CandleInterval, CandleRange, Quote } from "@/lib/types";
import { fromBinanceSymbol } from "./symbols";
import { knownName } from "./universe";

const TICKER_URL = "https://api.binance.com/api/v3/ticker/24hr";
const KLINES_URL = "https://api.binance.com/api/v3/klines";

async function binanceFetch(url: string): Promise<unknown> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Binance request failed: ${res.status} ${res.statusText}`);
  return res.json();
}

/** Binance quotes numeric fields as strings; this rejects non-finite values instead of trusting them. */
function toNumber(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`Binance returned a non-numeric value: ${String(value)}`);
  return n;
}

const tickerSchema = z.object({
  symbol: z.string(),
  lastPrice: z.string(),
  priceChange: z.string(),
  priceChangePercent: z.string(),
  prevClosePrice: z.string(),
  openPrice: z.string(),
  highPrice: z.string(),
  lowPrice: z.string(),
  volume: z.string(),
  closeTime: z.number(),
});

export async function getBinanceQuote(pair: string): Promise<Quote> {
  const json = tickerSchema.parse(await binanceFetch(`${TICKER_URL}?symbol=${encodeURIComponent(pair)}`));
  const symbol = fromBinanceSymbol(json.symbol);
  const price = toNumber(json.lastPrice);
  return {
    symbol,
    assetClass: "crypto",
    name: knownName(symbol) ?? symbol,
    price,
    change: toNumber(json.priceChange),
    changePercent: toNumber(json.priceChangePercent),
    previousClose: toNumber(json.prevClosePrice),
    dayHigh: toNumber(json.highPrice),
    dayLow: toNumber(json.lowPrice),
    dayOpen: toNumber(json.openPrice),
    volume: toNumber(json.volume),
    currency: "USD",
    marketState: "open", // crypto trades 24/7
    timestamp: json.closeTime,
  };
}

/** Stocker interval -> Binance kline interval. */
function toBinanceInterval(interval: CandleInterval): string {
  return interval === "1wk" ? "1w" : interval;
}

const RANGE_DAYS: Record<CandleRange, number> = {
  "1D": 1,
  "5D": 5,
  "1M": 30,
  "3M": 90,
  "6M": 182,
  "1Y": 365,
  "5Y": 365 * 5,
};

const INTERVAL_MINUTES: Record<CandleInterval, number> = {
  "1m": 1,
  "5m": 5,
  "15m": 15,
  "1h": 60,
  "1d": 1440,
  "1wk": 10080,
};

/** Binance caps `limit` at 1000 bars per request. */
function candleLimit(range: CandleRange, interval: CandleInterval): number {
  const totalMinutes = RANGE_DAYS[range] * 1440;
  const bars = Math.ceil(totalMinutes / INTERVAL_MINUTES[interval]);
  return Math.min(bars + 2, 1000);
}

// Each kline row: [openTime, open, high, low, close, volume, closeTime, ...].
// Numeric fields arrive as strings except the two timestamps.
const klineRowSchema = z
  .tuple([
    z.number(), // openTime
    z.string(), // open
    z.string(), // high
    z.string(), // low
    z.string(), // close
    z.string(), // volume
  ])
  .rest(z.unknown());

const klinesSchema = z.array(klineRowSchema);

export async function getBinanceCandles(
  pair: string,
  range: CandleRange,
  interval: CandleInterval,
): Promise<Candle[]> {
  const limit = candleLimit(range, interval);
  const url = `${KLINES_URL}?symbol=${encodeURIComponent(pair)}&interval=${toBinanceInterval(interval)}&limit=${limit}`;
  const rows = klinesSchema.parse(await binanceFetch(url));
  return rows.map((row) => ({
    time: Math.floor(row[0] / 1000),
    open: toNumber(row[1]),
    high: toNumber(row[2]),
    low: toNumber(row[3]),
    close: toNumber(row[4]),
    volume: toNumber(row[5]),
  }));
}
