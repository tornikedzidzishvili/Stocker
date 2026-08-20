/**
 * Stocker - shared type contract.
 *
 * This file is the interface every layer agrees on: market data, trading
 * engine, analytics and UI. Treat it as append-only during development;
 * changing an existing field breaks other layers.
 */

/* ---------------------------- Instruments ---------------------------- */

export type AssetClass = "stock" | "crypto";

export interface Instrument {
  /** Canonical Stocker symbol. Stocks: "AAPL". Crypto: "BTC-USD". */
  symbol: string;
  name: string;
  assetClass: AssetClass;
  /** "NASDAQ", "NYSE", "Binance", ... */
  exchange: string;
  currency: string;
}

/** Whether the venue is currently accepting trades. */
export type MarketState = "open" | "closed" | "pre" | "post";

export interface Quote {
  symbol: string;
  assetClass: AssetClass;
  name: string;
  /** Last traded price in `currency`. */
  price: number;
  /** Absolute change vs previous close. */
  change: number;
  /** Percent change vs previous close, e.g. -1.24 means -1.24%. */
  changePercent: number;
  previousClose: number;
  dayHigh: number;
  dayLow: number;
  dayOpen: number;
  volume: number;
  currency: string;
  marketState: MarketState;
  /** Epoch milliseconds when this quote was sourced. */
  timestamp: number;
  /** True when the value came from cache rather than a fresh upstream call. */
  stale?: boolean;
}

/** Chart bar. `time` is epoch SECONDS (lightweight-charts convention). */
export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type CandleRange = "1D" | "5D" | "1M" | "3M" | "6M" | "1Y" | "5Y";
export type CandleInterval = "1m" | "5m" | "15m" | "1h" | "1d" | "1wk";

export interface InstrumentProfile {
  symbol: string;
  name: string;
  assetClass: AssetClass;
  description?: string;
  sector?: string;
  industry?: string;
  marketCap?: number;
  peRatio?: number;
  eps?: number;
  dividendYield?: number;
  beta?: number;
  fiftyTwoWeekHigh?: number;
  fiftyTwoWeekLow?: number;
  averageVolume?: number;
  website?: string;
  employees?: number;
  /** Crypto-specific. */
  circulatingSupply?: number;
}

/* ------------------------------ Orders ------------------------------- */

export type OrderSide = "buy" | "sell";
export type OrderType = "market" | "limit" | "stop" | "stop_limit";
/** day = expires at session close; gtc = good till cancelled (90d cap). */
export type TimeInForce = "day" | "gtc";

export type OrderStatus =
  | "pending" // accepted, waiting for a fill (limit/stop, or market while closed)
  | "filled"
  | "cancelled"
  | "rejected"
  | "expired";

export interface Order {
  id: string;
  symbol: string;
  assetClass: AssetClass;
  side: OrderSide;
  type: OrderType;
  timeInForce: TimeInForce;
  /** Requested quantity. Fractional allowed for crypto only. */
  quantity: number;
  limitPrice: number | null;
  stopPrice: number | null;
  status: OrderStatus;
  filledQuantity: number;
  /** Volume-weighted average fill price, null until first fill. */
  averageFillPrice: number | null;
  /** Total commission + spread cost charged across fills. */
  fees: number;
  /**
   * Human-readable reason for `rejected` / `expired` / `cancelled`. Also
   * used, without changing `status`, to explain a `filled` catch-up fill
   * (an order whose session closed while the app wasn't running to
   * evaluate it — see `engine/catchup.ts`) or a still-`pending` order
   * that's waiting on a historical price to attempt one.
   */
  statusReason: string | null;
  /** Free-text rationale the trader wrote when placing the order. */
  note: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface Fill {
  id: string;
  orderId: string;
  symbol: string;
  side: OrderSide;
  quantity: number;
  price: number;
  fees: number;
  /** Modelled slippage in currency, already reflected in `price`. */
  slippage: number;
  filledAt: number;
}

/** What the engine needs to place an order. */
export interface PlaceOrderInput {
  symbol: string;
  side: OrderSide;
  type: OrderType;
  /** Provide exactly one of quantity or notional. */
  quantity?: number;
  /** Dollar amount to buy; engine converts to quantity. Buy orders only. */
  notional?: number;
  limitPrice?: number;
  stopPrice?: number;
  timeInForce?: TimeInForce;
  note?: string;
}

/* ---------------------------- Positions ------------------------------ */

export interface Position {
  symbol: string;
  name: string;
  assetClass: AssetClass;
  quantity: number;
  /** Average cost per unit, fees included. */
  averageCost: number;
  /** quantity * averageCost */
  costBasis: number;
  /** Live mark. Falls back to last known price when the quote is stale. */
  currentPrice: number;
  marketValue: number;
  unrealizedPnl: number;
  unrealizedPnlPercent: number;
  /** P&L since previous close, from the live quote. */
  dayPnl: number;
  dayPnlPercent: number;
  /** Share of total portfolio market value, 0-100. */
  allocationPercent: number;
  openedAt: number;
}

/** A completed round trip (position opened then fully or partly closed). */
export interface Trade {
  id: string;
  symbol: string;
  assetClass: AssetClass;
  quantity: number;
  entryPrice: number;
  exitPrice: number;
  entryAt: number;
  exitAt: number;
  /** Net of all fees. */
  realizedPnl: number;
  realizedPnlPercent: number;
  fees: number;
  /** Whole hours the position was held. */
  holdingPeriodHours: number;
  entryNote: string | null;
  exitNote: string | null;
}

/* ---------------------------- Portfolio ------------------------------ */

export interface Account {
  id: number;
  /** Uninvested cash available for new buys. */
  cash: number;
  /** Cash earmarked by resting buy orders; not spendable. */
  reservedCash: number;
  /** What the trader started with. Default 5000. */
  startingCapital: number;
  baseCurrency: string;
  createdAt: number;
}

export interface PortfolioSummary {
  cash: number;
  reservedCash: number;
  /** Sum of position market values. */
  positionsValue: number;
  /** cash + positionsValue */
  totalEquity: number;
  startingCapital: number;
  /** totalEquity - startingCapital */
  totalPnl: number;
  totalPnlPercent: number;
  /** Change in equity since previous market close. */
  dayPnl: number;
  dayPnlPercent: number;
  /** Realized P&L from closed trades, net of fees. */
  realizedPnl: number;
  unrealizedPnl: number;
  /** Total fees paid since inception. */
  totalFees: number;
  positionCount: number;
  /** positionsValue / totalEquity * 100 */
  investedPercent: number;
}

/** One point on the equity curve. `date` is ISO yyyy-mm-dd. */
export interface EquityPoint {
  date: string;
  equity: number;
  cash: number;
  positionsValue: number;
  /** Cumulative deposits at this date, for time-weighted return math. */
  invested: number;
}

/* ---------------------------- Analytics ------------------------------ */

export interface PerformanceMetrics {
  totalReturnPercent: number;
  /** Compound annual growth rate, percent. Null until 30d of history. */
  cagr: number | null;
  /** Annualised standard deviation of daily returns, percent. */
  volatility: number | null;
  sharpeRatio: number | null;
  sortinoRatio: number | null;
  /** Largest peak-to-trough equity decline, percent (positive number). */
  maxDrawdown: number;
  currentDrawdown: number;
  /** Best and worst single day, percent. */
  bestDayPercent: number | null;
  worstDayPercent: number | null;
}

export interface TradingStats {
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  /** 0-100 */
  winRate: number;
  averageWin: number;
  averageLoss: number;
  /** gross profit / gross loss. Infinity when there are no losses. */
  profitFactor: number;
  /** (avgWin * winRate) - (avgLoss * lossRate) */
  expectancy: number;
  largestWin: number;
  largestLoss: number;
  averageHoldingHours: number;
  totalFeesPaid: number;
  longestWinStreak: number;
  longestLossStreak: number;
}

export interface BenchmarkComparison {
  /** "SPY" by default. */
  symbol: string;
  name: string;
  portfolioReturnPercent: number;
  benchmarkReturnPercent: number;
  /** portfolio - benchmark */
  alphaPercent: number;
  /** Aligned series for charting, same dates as the equity curve. */
  series: Array<{ date: string; portfolio: number; benchmark: number }>;
}

export interface AllocationSlice {
  /** Symbol, sector or asset class depending on the breakdown requested. */
  label: string;
  value: number;
  percent: number;
}

export interface AnalyticsResponse {
  performance: PerformanceMetrics;
  stats: TradingStats;
  equityCurve: EquityPoint[];
  benchmark: BenchmarkComparison | null;
  allocationBySymbol: AllocationSlice[];
  allocationByAssetClass: AllocationSlice[];
  allocationBySector: AllocationSlice[];
  /** Per-symbol realized + unrealized contribution, best first. */
  symbolPerformance: Array<{
    symbol: string;
    name: string;
    realizedPnl: number;
    unrealizedPnl: number;
    totalPnl: number;
    trades: number;
  }>;
  /** Coaching insights derived from the stats. */
  insights: Insight[];
}

export type InsightTone = "positive" | "warning" | "neutral";

export interface Insight {
  id: string;
  tone: InsightTone;
  title: string;
  /** One or two sentences, plain language, aimed at a learner. */
  body: string;
  /** Optional metric that triggered it, for display. */
  metric?: string;
}

/* -------------------------- Watchlist & journal ---------------------- */

export interface WatchlistItem {
  symbol: string;
  name: string;
  assetClass: AssetClass;
  addedAt: number;
  note: string | null;
}

export interface JournalEntry {
  id: string;
  /** Null for general notes not tied to an instrument. */
  symbol: string | null;
  /** Set when the entry was auto-created by placing an order. */
  orderId: string | null;
  title: string;
  body: string;
  /** Chosen tags, e.g. ["breakout", "earnings"]. */
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

/* ---------------------------- API envelope --------------------------- */

/** Every /api route returns this shape. */
export type ApiResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string };

/* ---------------------------- Settings ------------------------------- */

export interface TradingSettings {
  /** Flat per-trade commission on stocks, USD. Default 0. */
  stockCommission: number;
  /** Percent fee on crypto notional, e.g. 0.1 = 0.10%. Default 0.1. */
  cryptoFeePercent: number;
  /** Percent slippage applied to market orders. Default 0.03. */
  slippagePercent: number;
  /**
   * When true (default), stock orders placed outside 09:30-16:00 ET are queued
   * as `pending` and fill at the next open, the way a real broker behaves.
   * When false, session hours are ignored and such orders fill immediately.
   * Crypto is unaffected either way - it trades 24/7.
   */
  enforceMarketHours: boolean;
  /** Allow fractional share quantities on stocks. Default false. */
  allowFractionalStocks: boolean;
  benchmarkSymbol: string;
}
