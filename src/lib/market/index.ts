/**
 * Public facade for market data. Every other layer (API routes, the trading
 * engine) should import from here rather than reaching into `yahoo.ts` /
 * `binance.ts` directly — this is where source selection, fallback and
 * caching are decided.
 */

import type {
  Candle,
  CandleInterval,
  CandleRange,
  Instrument,
  InstrumentProfile,
  MarketState,
  Quote,
} from "@/lib/types";
import { parseSymbol, toBinanceSymbol } from "./symbols";
import { getMarketState as computeMarketState, nextClose, nextOpen } from "./hours";
import { getQuoteCached, getProfileCached, getCandlesCached } from "./cache";
import { getYahooQuote, getYahooCandles, getYahooChartProfile, searchYahoo, searchHitToInstrument } from "./yahoo";
import type { SearchHit } from "./yahoo";
import { getBinanceQuote, getBinanceCandles } from "./binance";
import { STOCK_UNIVERSE, ETF_UNIVERSE, CRYPTO_UNIVERSE } from "./universe";

/* -------------------------------- quotes -------------------------------- */

/** Crypto tries Binance first (lower latency, real-time); Yahoo mirrors the same pairs if Binance is unreachable (geo-block/outage). */
async function fetchLiveQuote(symbol: string): Promise<Quote> {
  const parsed = parseSymbol(symbol);
  if (parsed.assetClass === "crypto") {
    const pair = toBinanceSymbol(parsed.symbol);
    if (pair) {
      try {
        return await getBinanceQuote(pair);
      } catch (err) {
        console.error("[market] Binance quote failed, falling back to Yahoo:", parsed.symbol, err);
      }
    }
    return getYahooQuote(parsed.symbol);
  }
  return getYahooQuote(parsed.symbol);
}

export async function getQuote(symbol: string): Promise<Quote> {
  const parsed = parseSymbol(symbol);
  return getQuoteCached(parsed.symbol, parsed.assetClass, () => fetchLiveQuote(parsed.symbol));
}

/** Parallel, deduped, partial-failure-tolerant. A bad symbol among many just doesn't appear in the result. */
export async function getQuotes(symbols: string[]): Promise<Quote[]> {
  const unique = Array.from(new Set(symbols.map((s) => parseSymbol(s).symbol)));
  const settled = await Promise.allSettled(unique.map((s) => getQuote(s)));
  const quotes: Quote[] = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") quotes.push(r.value);
    else console.error("[market] quote failed for", unique[i], r.reason);
  });
  return quotes;
}

/* -------------------------------- candles -------------------------------- */

/** Range -> Interval mapping from the build contract, used when the caller doesn't pin one. */
function defaultInterval(range: CandleRange): CandleInterval {
  switch (range) {
    case "1D":
      return "5m";
    case "5D":
      return "15m";
    case "1M":
    case "3M":
    case "6M":
    case "1Y":
      return "1d";
    case "5Y":
      return "1wk";
  }
}

async function fetchLiveCandles(
  symbol: string,
  range: CandleRange,
  interval: CandleInterval,
): Promise<Candle[]> {
  const parsed = parseSymbol(symbol);
  if (parsed.assetClass === "crypto") {
    const pair = toBinanceSymbol(parsed.symbol);
    if (pair) {
      try {
        return await getBinanceCandles(pair, range, interval);
      } catch (err) {
        console.error("[market] Binance candles failed, falling back to Yahoo:", parsed.symbol, err);
      }
    }
    return getYahooCandles(parsed.symbol, range, interval);
  }
  return getYahooCandles(parsed.symbol, range, interval);
}

export async function getCandles(
  symbol: string,
  range: CandleRange,
  interval?: CandleInterval,
): Promise<Candle[]> {
  const parsed = parseSymbol(symbol);
  const resolvedInterval = interval ?? defaultInterval(range);
  const cacheKey = `${parsed.symbol}:${range}:${resolvedInterval}`;
  return getCandlesCached(cacheKey, resolvedInterval, () =>
    fetchLiveCandles(parsed.symbol, range, resolvedInterval),
  );
}

/* -------------------------------- search -------------------------------- */

export async function searchInstruments(query: string): Promise<Instrument[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const hits = await searchYahoo(trimmed);
  return hits.map(searchHitToInstrument);
}

/* -------------------------------- profile -------------------------------- */

/** Chart `meta` (52w high/low) plus a same-symbol search hit's sector/industry — no `quoteSummary` (see yahoo.ts docs). */
async function fetchLiveProfile(symbol: string): Promise<InstrumentProfile> {
  const [chartProfile, hits] = await Promise.all([
    getYahooChartProfile(symbol),
    searchYahoo(symbol).catch((): SearchHit[] => []),
  ]);
  const match = hits.find((h) => h.symbol === symbol);
  return {
    ...chartProfile,
    sector: match?.sector,
    industry: match?.industry,
  };
}

export async function getProfile(symbol: string): Promise<InstrumentProfile> {
  const parsed = parseSymbol(symbol);
  return getProfileCached(parsed.symbol, () => fetchLiveProfile(parsed.symbol));
}

/* -------------------------------- movers -------------------------------- */

export interface MoversResult {
  gainers: Quote[];
  losers: Quote[];
  actives: Quote[];
  crypto: Quote[];
}

const MOVERS_COUNT = 10;

/** Yahoo has no free movers endpoint — quotes a curated universe (`universe.ts`) and sorts. */
export async function getMovers(): Promise<MoversResult> {
  const stockSymbols = [...STOCK_UNIVERSE, ...ETF_UNIVERSE].map((e) => e.symbol);
  const cryptoSymbols = CRYPTO_UNIVERSE.map((e) => e.symbol);

  const [stockQuotes, cryptoQuotes] = await Promise.all([
    getQuotes(stockSymbols),
    getQuotes(cryptoSymbols),
  ]);

  const byChangeDesc = [...stockQuotes].sort((a, b) => b.changePercent - a.changePercent);
  const byVolumeDesc = [...stockQuotes].sort((a, b) => b.volume - a.volume);

  return {
    gainers: byChangeDesc.slice(0, MOVERS_COUNT),
    losers: byChangeDesc.slice(-MOVERS_COUNT).reverse(),
    actives: byVolumeDesc.slice(0, MOVERS_COUNT),
    crypto: [...cryptoQuotes].sort((a, b) => b.changePercent - a.changePercent),
  };
}

/* -------------------------------- status -------------------------------- */

export interface MarketStatus {
  stock: MarketState;
  nextOpen: number;
  nextClose: number;
}

export function getMarketStatus(): MarketStatus {
  return {
    stock: computeMarketState("stock"),
    nextOpen: nextOpen(),
    nextClose: nextClose(),
  };
}

// Re-exported so downstream layers (e.g. the trading engine deciding
// whether to queue an order) don't need to import `symbols.ts`/`hours.ts`
// directly.
export { parseSymbol } from "./symbols";
export { getMarketState } from "./hours";
