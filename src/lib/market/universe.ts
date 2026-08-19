/**
 * Curated symbol universes. Yahoo has no free "top movers" endpoint, so
 * `/api/market/movers` works by quoting a fixed basket and sorting the
 * results — this is that basket. Also doubles as the name lookup for
 * crypto quotes, since Binance's ticker has no name field.
 */

export interface UniverseEntry {
  symbol: string;
  name: string;
}

/** ~30 large-cap US stocks spanning sectors, for the movers/actives basket. */
export const STOCK_UNIVERSE: UniverseEntry[] = [
  { symbol: "AAPL", name: "Apple Inc." },
  { symbol: "MSFT", name: "Microsoft Corporation" },
  { symbol: "GOOGL", name: "Alphabet Inc." },
  { symbol: "AMZN", name: "Amazon.com, Inc." },
  { symbol: "NVDA", name: "NVIDIA Corporation" },
  { symbol: "META", name: "Meta Platforms, Inc." },
  { symbol: "TSLA", name: "Tesla, Inc." },
  { symbol: "BRK-B", name: "Berkshire Hathaway Inc." },
  { symbol: "JPM", name: "JPMorgan Chase & Co." },
  { symbol: "V", name: "Visa Inc." },
  { symbol: "UNH", name: "UnitedHealth Group Incorporated" },
  { symbol: "XOM", name: "Exxon Mobil Corporation" },
  { symbol: "JNJ", name: "Johnson & Johnson" },
  { symbol: "WMT", name: "Walmart Inc." },
  { symbol: "PG", name: "Procter & Gamble Company" },
  { symbol: "MA", name: "Mastercard Incorporated" },
  { symbol: "HD", name: "Home Depot, Inc." },
  { symbol: "CVX", name: "Chevron Corporation" },
  { symbol: "MRK", name: "Merck & Co., Inc." },
  { symbol: "ABBV", name: "AbbVie Inc." },
  { symbol: "PEP", name: "PepsiCo, Inc." },
  { symbol: "KO", name: "Coca-Cola Company" },
  { symbol: "COST", name: "Costco Wholesale Corporation" },
  { symbol: "AVGO", name: "Broadcom Inc." },
  { symbol: "ADBE", name: "Adobe Inc." },
  { symbol: "CRM", name: "Salesforce, Inc." },
  { symbol: "NFLX", name: "Netflix, Inc." },
  { symbol: "AMD", name: "Advanced Micro Devices, Inc." },
  { symbol: "INTC", name: "Intel Corporation" },
  { symbol: "DIS", name: "Walt Disney Company" },
];

/** Major ETFs, kept separate from single names for the movers "actives" mix. */
export const ETF_UNIVERSE: UniverseEntry[] = [
  { symbol: "SPY", name: "SPDR S&P 500 ETF Trust" },
  { symbol: "QQQ", name: "Invesco QQQ Trust" },
  { symbol: "DIA", name: "SPDR Dow Jones Industrial Average ETF" },
  { symbol: "IWM", name: "iShares Russell 2000 ETF" },
  { symbol: "VOO", name: "Vanguard S&P 500 ETF" },
  { symbol: "VTI", name: "Vanguard Total Stock Market ETF" },
  { symbol: "GLD", name: "SPDR Gold Shares" },
  { symbol: "XLK", name: "Technology Select Sector SPDR Fund" },
];

/**
 * Top crypto by market cap. Not every pair is guaranteed live on Binance at
 * any given time — callers must tolerate individual failures (see
 * `getQuotes`), which is also why this list is deliberately conservative.
 */
export const CRYPTO_UNIVERSE: UniverseEntry[] = [
  { symbol: "BTC-USD", name: "Bitcoin" },
  { symbol: "ETH-USD", name: "Ethereum" },
  { symbol: "BNB-USD", name: "BNB" },
  { symbol: "SOL-USD", name: "Solana" },
  { symbol: "XRP-USD", name: "XRP" },
  { symbol: "ADA-USD", name: "Cardano" },
  { symbol: "DOGE-USD", name: "Dogecoin" },
  { symbol: "AVAX-USD", name: "Avalanche" },
  { symbol: "DOT-USD", name: "Polkadot" },
  { symbol: "LINK-USD", name: "Chainlink" },
  { symbol: "LTC-USD", name: "Litecoin" },
  { symbol: "BCH-USD", name: "Bitcoin Cash" },
  { symbol: "UNI-USD", name: "Uniswap" },
  { symbol: "ATOM-USD", name: "Cosmos" },
  { symbol: "XLM-USD", name: "Stellar" },
  { symbol: "ETC-USD", name: "Ethereum Classic" },
  { symbol: "NEAR-USD", name: "NEAR Protocol" },
  { symbol: "TRX-USD", name: "TRON" },
];

const NAME_BY_SYMBOL = new Map(
  [...STOCK_UNIVERSE, ...ETF_UNIVERSE, ...CRYPTO_UNIVERSE].map((e) => [e.symbol, e.name]),
);

/** Best-effort name lookup for symbols in the curated universes. */
export function knownName(symbol: string): string | undefined {
  return NAME_BY_SYMBOL.get(symbol);
}
