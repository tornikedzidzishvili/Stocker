/**
 * The app's glossary. Anywhere a jargon word appears, wrap it in `<Explain>`
 * and it gets a dotted underline plus this definition on hover or focus.
 *
 * House style for a definition: one or two sentences, second person, no other
 * jargon inside it, and where a number is involved say what a good one looks
 * like. `/learn` renders this same table, so a term added here shows up there
 * automatically.
 */
export interface Term {
  /** Display name. Falls back to the key when omitted. */
  title: string;
  /** Plain-language definition. Keep it under ~40 words. */
  body: string;
  /** Grouping used by /learn. */
  category: "orders" | "performance" | "risk" | "portfolio" | "market";
}

export const TERMS = {
  /* -------------------------------- orders ------------------------------- */
  "market-order": {
    title: "Market order",
    body: "Buy or sell right now at whatever the current price is. You are certain to trade, but not certain of the price you get.",
    category: "orders",
  },
  "limit-order": {
    title: "Limit order",
    body: "Buy or sell only at your price or better. You control the price, but the trade may never happen if the market does not reach it.",
    category: "orders",
  },
  "stop-order": {
    title: "Stop order",
    body: "A market order that stays asleep until the price crosses your stop level. Traders use it to cap a loss on a position they already hold.",
    category: "orders",
  },
  "stop-limit-order": {
    title: "Stop-limit order",
    body: "A stop that turns into a limit order rather than a market order. It protects you from a terrible fill, at the risk of no fill at all.",
    category: "orders",
  },
  "time-in-force": {
    title: "Time in force",
    body: "How long an unfilled order stays alive. 'Day' expires at the closing bell; 'GTC' (good till cancelled) waits until you cancel it.",
    category: "orders",
  },
  slippage: {
    title: "Slippage",
    body: "The gap between the price you saw and the price you actually got. Stocker models it as a small cost that always works against you.",
    category: "orders",
  },
  "bid-ask-spread": {
    title: "Bid-ask spread",
    body: "The difference between the best price someone will buy at and the best price someone will sell at. You pay it on every round trip.",
    category: "orders",
  },
  notional: {
    title: "Notional",
    body: "The dollar size of a trade, as opposed to the number of shares. Buying $500 of a $250 stock is a notional order for 2 shares.",
    category: "orders",
  },
  "fill-price": {
    title: "Fill price",
    body: "The price your order actually traded at. When an order fills in pieces, this is the average across them.",
    category: "orders",
  },

  /* ----------------------------- performance ----------------------------- */
  "unrealized-pnl": {
    title: "Unrealized P&L",
    body: "Profit or loss on positions you still hold. It moves every time the price moves and is not real money until you sell.",
    category: "performance",
  },
  "realized-pnl": {
    title: "Realized P&L",
    body: "Profit or loss you locked in by closing a position, after fees. This is the number that actually changed your cash.",
    category: "performance",
  },
  "cost-basis": {
    title: "Cost basis",
    body: "What you paid for a position, fees included. Your profit is what it is worth today minus this.",
    category: "performance",
  },
  "win-rate": {
    title: "Win rate",
    body: "The share of your closed trades that made money. A high win rate means little on its own — small wins and large losses still lose.",
    category: "performance",
  },
  "profit-factor": {
    title: "Profit factor",
    body: "Total money made divided by total money lost. Above 1.0 means you are ahead; above 1.5 is generally considered healthy.",
    category: "performance",
  },
  expectancy: {
    title: "Expectancy",
    body: "The average dollar result of one of your trades, wins and losses combined. Positive expectancy is the whole game.",
    category: "performance",
  },
  cagr: {
    title: "CAGR",
    body: "The steady yearly growth rate that would produce your actual result. It smooths a bumpy year into one comparable number.",
    category: "performance",
  },
  alpha: {
    title: "Alpha",
    body: "How much you beat the benchmark by. Negative alpha means simply buying an index fund would have done better than your trading.",
    category: "performance",
  },
  benchmark: {
    title: "Benchmark",
    body: "The index you measure yourself against — SPY, the S&P 500 ETF, by default. It is the return you could have had for no effort.",
    category: "performance",
  },
  "holding-period": {
    title: "Holding period",
    body: "How long you kept a position between opening and closing it. Short average holds usually mean you are paying more in costs.",
    category: "performance",
  },

  /* -------------------------------- risk --------------------------------- */
  "sharpe-ratio": {
    title: "Sharpe ratio",
    body: "Return earned per unit of volatility. It asks whether your gains were worth the bumpiness. Above 1.0 is good; above 2.0 is rare.",
    category: "risk",
  },
  "sortino-ratio": {
    title: "Sortino ratio",
    body: "Like the Sharpe ratio, but it only counts downward swings as risk. Useful when your good days are much bigger than your bad ones.",
    category: "risk",
  },
  "max-drawdown": {
    title: "Max drawdown",
    body: "The worst peak-to-trough fall your account has ever taken. It is the honest answer to 'how bad did it get?'.",
    category: "risk",
  },
  drawdown: {
    title: "Drawdown",
    body: "How far below its highest-ever value your account sits right now. Zero means you are at a new high.",
    category: "risk",
  },
  volatility: {
    title: "Volatility",
    body: "How much your returns swing around day to day, stated as a yearly percentage. Higher means a rougher ride, not necessarily worse.",
    category: "risk",
  },
  beta: {
    title: "Beta",
    body: "How strongly a stock moves with the wider market. Beta 1.0 moves with it; 1.5 amplifies it; below 1.0 dampens it.",
    category: "risk",
  },
  concentration: {
    title: "Concentration",
    body: "How much of your money sits in one position. A single name above about 20% of the portfolio means one company drives your result.",
    category: "risk",
  },

  /* ------------------------------ portfolio ------------------------------ */
  equity: {
    title: "Total equity",
    body: "Everything your account is worth: uninvested cash plus the current value of every position.",
    category: "portfolio",
  },
  "buying-power": {
    title: "Buying power",
    body: "Cash you can actually spend right now. It excludes money already reserved by orders waiting to fill.",
    category: "portfolio",
  },
  "reserved-cash": {
    title: "Reserved cash",
    body: "Money set aside for buy orders that have not filled yet. It is still yours, but you cannot spend it twice.",
    category: "portfolio",
  },
  allocation: {
    title: "Allocation",
    body: "The share of your portfolio a position takes up. Watching it is how you notice one bet quietly taking over.",
    category: "portfolio",
  },
  "day-pnl": {
    title: "Day P&L",
    body: "How much your account has moved since yesterday's closing price. It resets every trading day.",
    category: "portfolio",
  },
  diversification: {
    title: "Diversification",
    body: "Spreading money across names, sectors and asset classes so one bad outcome cannot sink the account.",
    category: "portfolio",
  },

  /* -------------------------------- market ------------------------------- */
  "market-hours": {
    title: "Market hours",
    body: "US stocks trade 09:30 to 16:00 New York time on weekdays. Orders you place outside those hours wait for the next open.",
    category: "market",
  },
  "pre-market": {
    title: "Pre-market",
    body: "Trading before the 09:30 open. Prices move on thin volume, so they can be misleading. Stocker queues your orders instead.",
    category: "market",
  },
  "after-hours": {
    title: "After hours",
    body: "Trading after the 16:00 close. Same caveat as pre-market: few participants, jumpy prices.",
    category: "market",
  },
  "previous-close": {
    title: "Previous close",
    body: "Yesterday's final price. Every 'today's change' number in the app is measured from it.",
    category: "market",
  },
  volume: {
    title: "Volume",
    body: "How many shares changed hands. Heavy volume behind a price move means more people agreed with it.",
    category: "market",
  },
  "market-cap": {
    title: "Market cap",
    body: "The total value of a company's shares: price times shares outstanding. It is how you tell a giant from a minnow.",
    category: "market",
  },
  "pe-ratio": {
    title: "P/E ratio",
    body: "Share price divided by yearly earnings per share. Roughly, how many years of current profit you are paying for.",
    category: "market",
  },
  "dividend-yield": {
    title: "Dividend yield",
    body: "The yearly dividend as a percentage of the share price — the cash a company pays you just for holding it.",
    category: "market",
  },
  eps: {
    title: "EPS",
    body: "Earnings per share: the company's profit divided by its share count. The 'E' in the P/E ratio.",
    category: "market",
  },
  "asset-class": {
    title: "Asset class",
    body: "The family an instrument belongs to. Stocker trades two: stocks (weekday market hours) and crypto (around the clock).",
    category: "market",
  },
  "fractional-shares": {
    title: "Fractional shares",
    body: "Buying part of a share. Off by default here — sizing a position in whole shares is part of what you are practising.",
    category: "market",
  },
} as const satisfies Record<string, Term>;

export type TermKey = keyof typeof TERMS;

export function getTerm(key: string): Term | undefined {
  return (TERMS as Record<string, Term>)[key];
}

export const TERM_CATEGORIES: Array<{ id: Term["category"]; title: string }> = [
  { id: "orders", title: "Placing orders" },
  { id: "portfolio", title: "Your portfolio" },
  { id: "performance", title: "Measuring performance" },
  { id: "risk", title: "Risk" },
  { id: "market", title: "The market" },
];

/** Terms in a category, alphabetical — what `/learn` iterates over. */
export function termsByCategory(category: Term["category"]): Array<[string, Term]> {
  return Object.entries(TERMS as Record<string, Term>)
    .filter(([, term]) => term.category === category)
    .sort((a, b) => a[1].title.localeCompare(b[1].title));
}
