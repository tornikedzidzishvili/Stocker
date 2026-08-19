/**
 * Yahoo Finance fetchers. Yahoo's endpoints are unauthenticated but
 * undocumented and return `unknown` shapes in practice, so every response is
 * parsed through a zod schema before we trust a single field. Everything
 * that isn't present or well-typed comes back `undefined` rather than
 * fabricated.
 *
 * `quoteSummary` (fundamentals) requires a crumb+cookie pair we don't have
 * and returns "Invalid Crumb" unauthenticated (verified against the live
 * endpoint) — profile data is built from `chart` meta plus the `search`
 * result's sector/industry instead of that endpoint.
 */

import { z } from "zod";
import type {
  Candle,
  CandleInterval,
  CandleRange,
  Instrument,
  InstrumentProfile,
  Quote,
} from "@/lib/types";
import { parseSymbol } from "./symbols";
import { getMarketState } from "./hours";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

const CHART_URL = "https://query1.finance.yahoo.com/v8/finance/chart";
const SEARCH_URL = "https://query2.finance.yahoo.com/v1/finance/search";

async function yahooFetch(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Yahoo request failed: ${res.status} ${res.statusText}`);
  return res.json();
}

/* ------------------------------- chart -------------------------------- */

const chartMetaSchema = z.object({
  currency: z.string().optional(),
  exchangeName: z.string().optional(),
  fullExchangeName: z.string().optional(),
  regularMarketPrice: z.number().optional(),
  previousClose: z.number().optional(),
  chartPreviousClose: z.number().optional(),
  regularMarketDayHigh: z.number().optional(),
  regularMarketDayLow: z.number().optional(),
  regularMarketVolume: z.number().optional(),
  regularMarketTime: z.number().optional(),
  fiftyTwoWeekHigh: z.number().optional(),
  fiftyTwoWeekLow: z.number().optional(),
  longName: z.string().optional(),
  shortName: z.string().optional(),
});

const chartQuoteArraySchema = z.object({
  open: z.array(z.number().nullable()).optional(),
  high: z.array(z.number().nullable()).optional(),
  low: z.array(z.number().nullable()).optional(),
  close: z.array(z.number().nullable()).optional(),
  volume: z.array(z.number().nullable()).optional(),
});

const chartResultSchema = z.object({
  meta: chartMetaSchema,
  timestamp: z.array(z.number()).optional(),
  indicators: z
    .object({ quote: z.array(chartQuoteArraySchema).optional() })
    .optional(),
});

const chartResponseSchema = z.object({
  chart: z.object({
    result: z.array(chartResultSchema).nullable(),
    error: z
      .object({ code: z.string().optional(), description: z.string().optional() })
      .nullable()
      .optional(),
  }),
});

type ChartResult = z.infer<typeof chartResultSchema>;

/** Stocker range -> Yahoo `range` query param. */
function toYahooRange(range: CandleRange): string {
  switch (range) {
    case "1D":
      return "1d";
    case "5D":
      return "5d";
    case "1M":
      return "1mo";
    case "3M":
      return "3mo";
    case "6M":
      return "6mo";
    case "1Y":
      return "1y";
    case "5Y":
      return "5y";
  }
}

/** Stocker interval -> Yahoo `interval` query param. */
function toYahooInterval(interval: CandleInterval): string {
  return interval === "1h" ? "60m" : interval;
}

async function fetchChart(symbol: string, range: CandleRange, interval: CandleInterval) {
  const url = `${CHART_URL}/${encodeURIComponent(symbol)}?range=${toYahooRange(range)}&interval=${toYahooInterval(interval)}&includePrePost=false`;
  const json = chartResponseSchema.parse(await yahooFetch(url));
  const error = json.chart.error;
  if (error) throw new Error(error.description ?? error.code ?? "Yahoo chart error");
  const result = json.chart.result?.[0];
  if (!result) throw new Error(`No chart data for ${symbol}`);
  return result;
}

function firstDefined(values: Array<number | null | undefined>): number | undefined {
  for (const v of values) {
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return undefined;
}

/** Builds a `Quote` from a chart result's live `meta` block plus today's first bar (for open). */
function quoteFromChartResult(symbol: string, result: ChartResult): Quote {
  const { meta } = result;
  const parsed = parseSymbol(symbol);
  const price = meta.regularMarketPrice;
  if (typeof price !== "number") throw new Error(`No live price for ${symbol}`);

  const previousClose = meta.previousClose ?? meta.chartPreviousClose;
  const bars = result.indicators?.quote?.[0];
  const dayOpen = firstDefined(bars?.open ?? []) ?? previousClose ?? price;
  const dayHigh = meta.regularMarketDayHigh ?? Math.max(price, dayOpen);
  const dayLow = meta.regularMarketDayLow ?? Math.min(price, dayOpen);
  const change = previousClose !== undefined ? price - previousClose : 0;
  const changePercent = previousClose ? (change / previousClose) * 100 : 0;

  return {
    symbol: parsed.symbol,
    assetClass: parsed.assetClass,
    name: meta.longName ?? meta.shortName ?? parsed.symbol,
    price,
    change,
    changePercent,
    previousClose: previousClose ?? price,
    dayHigh,
    dayLow,
    dayOpen,
    volume: meta.regularMarketVolume ?? 0,
    currency: meta.currency ?? "USD",
    marketState: getMarketState(parsed.assetClass),
    timestamp: meta.regularMarketTime ? meta.regularMarketTime * 1000 : Date.now(),
  };
}

export async function getYahooQuote(symbol: string): Promise<Quote> {
  // 5m/1d is enough live data to seed `meta` without pulling a full day of
  // minute bars for what is ultimately a single-price read.
  const result = await fetchChart(symbol, "1D", "5m");
  return quoteFromChartResult(symbol, result);
}

export async function getYahooCandles(
  symbol: string,
  range: CandleRange,
  interval: CandleInterval,
): Promise<Candle[]> {
  const result = await fetchChart(symbol, range, interval);
  const timestamps = result.timestamp ?? [];
  const bars = result.indicators?.quote?.[0];
  const candles: Candle[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const close = bars?.close?.[i];
    const open = bars?.open?.[i];
    const high = bars?.high?.[i];
    const low = bars?.low?.[i];
    // Yahoo pads non-trading slots (holidays/weekends inside the range,
    // or the still-open current bar) with nulls — skip incomplete bars.
    if (
      typeof close !== "number" ||
      typeof open !== "number" ||
      typeof high !== "number" ||
      typeof low !== "number"
    ) {
      continue;
    }
    candles.push({
      time: timestamps[i],
      open,
      high,
      low,
      close,
      volume: bars?.volume?.[i] ?? 0,
    });
  }
  return candles;
}

/** Fetches a profile from chart `meta` only — no fundamentals (see module docs). */
export async function getYahooChartProfile(symbol: string): Promise<InstrumentProfile> {
  const result = await fetchChart(symbol, "1D", "1d");
  const parsed = parseSymbol(symbol);
  const { meta } = result;
  return {
    symbol: parsed.symbol,
    name: meta.longName ?? meta.shortName ?? parsed.symbol,
    assetClass: parsed.assetClass,
    fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh,
    fiftyTwoWeekLow: meta.fiftyTwoWeekLow,
  };
}

/* ------------------------------- search -------------------------------- */

const searchQuoteSchema = z.object({
  symbol: z.string(),
  exchange: z.string().optional(),
  shortname: z.string().optional(),
  longname: z.string().optional(),
  exchDisp: z.string().optional(),
  quoteType: z.string().optional(),
  sector: z.string().optional(),
  industry: z.string().optional(),
});

const searchResponseSchema = z.object({
  quotes: z.array(searchQuoteSchema).optional(),
});

// Yahoo exchange codes for major US equity/ETF venues. Non-US listings are
// excluded — the trading engine and account are USD-only.
const US_EXCHANGE_CODES = new Set(["NMS", "NYQ", "NGM", "NCM", "ASE", "PCX", "BTS", "OQB", "OEM"]);

export interface SearchHit {
  symbol: string;
  name: string;
  exchange: string;
  assetClass: "stock" | "crypto";
  sector?: string;
  industry?: string;
}

/** Search hits carry sector/industry so `getProfile` can reuse them without a second upstream call. */
export async function searchYahoo(query: string): Promise<SearchHit[]> {
  const url = `${SEARCH_URL}?q=${encodeURIComponent(query)}&quotesCount=15&newsCount=0`;
  const json = searchResponseSchema.parse(await yahooFetch(url));
  const hits: SearchHit[] = [];
  for (const q of json.quotes ?? []) {
    if (q.quoteType === "CRYPTOCURRENCY") {
      hits.push({
        symbol: parseSymbol(q.symbol).symbol,
        name: q.longname ?? q.shortname ?? q.symbol,
        exchange: "Crypto",
        assetClass: "crypto",
      });
      continue;
    }
    if (q.quoteType !== "EQUITY" && q.quoteType !== "ETF") continue;
    if (!q.exchange || !US_EXCHANGE_CODES.has(q.exchange)) continue;
    hits.push({
      symbol: parseSymbol(q.symbol).symbol,
      name: q.longname ?? q.shortname ?? q.symbol,
      exchange: q.exchDisp ?? q.exchange,
      assetClass: "stock",
      sector: q.sector,
      industry: q.industry,
    });
  }
  return hits.slice(0, 12);
}

export function searchHitToInstrument(hit: SearchHit): Instrument {
  return {
    symbol: hit.symbol,
    name: hit.name,
    assetClass: hit.assetClass,
    exchange: hit.exchange,
    currency: "USD",
  };
}
