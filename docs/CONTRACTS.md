# Stocker — build contract

Paper-trading sandbox. Real market data, virtual $5,000. Goal: **learn to invest**,
mainly in stocks. Single local user, no auth.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript strict · Tailwind v4 ·
`node:sqlite` (built into Node 24, no native build) · lightweight-charts v5 (price
charts) · Recharts (analytics charts) · TanStack Query v5 (client data) · lucide-react.

Run: `npm run dev` → http://localhost:3100. Verify with `npm run typecheck`.

---

## 1. Non-negotiable rules

1. **`src/lib/types.ts` is the contract.** Import types from `@/lib/types`. Do not
   redefine them locally. Do not edit existing fields; append only if genuinely needed.
2. **Stay inside your assigned file paths.** Other agents work in parallel. Writing
   outside your paths causes conflicts and lost work.
3. Every `/api` route returns `ApiResponse<T>` via the helpers in `@/lib/api`
   (`ok()`, `fail()`, `handle()`). Never return a bare object.
4. Server-only modules (anything importing `@/lib/db`) must never be imported by a
   `"use client"` component. Client components talk to the app only through `/api`.
5. TypeScript strict. No `any` (use `unknown` + narrowing). No non-null `!` on
   upstream API data — validate it.
6. Money maths: round to cents with `Math.round(x * 100) / 100` when persisting cash.
   Never persist floating dust.
7. Comment *why*, not *what*. Match the tone of `src/lib/db.ts`.

## 2. Symbol convention

| Asset  | Stocker symbol | Yahoo       | Binance    |
| ------ | -------------- | ----------- | ---------- |
| Stock  | `AAPL`         | `AAPL`      | —          |
| ETF    | `SPY`          | `SPY`       | —          |
| Crypto | `BTC-USD`      | `BTC-USD`   | `BTCUSDT`  |

`assetClass` is `"crypto"` iff the symbol ends in `-USD`. A single helper
`parseSymbol()` in `src/lib/market/symbols.ts` owns this rule; everyone else calls it.

## 3. Cost & session model

Defaults live in `src/lib/settings.ts` (`DEFAULT_SETTINGS`), user-editable:

- Stocks: $0 commission, market orders fill at last price ± `slippagePercent` (0.03%)
  against the trader (buys fill higher, sells lower).
- Crypto: `cryptoFeePercent` (0.10%) of notional, 24/7 trading, fractional allowed.
- Stock market hours: 09:30–16:00 America/New_York, Mon–Fri, minus US holidays.
  Outside hours a stock order is **queued as `pending`**, not rejected, and fills at
  the next open. Crypto never queues.
- Fractional stock shares are off by default (`allowFractionalStocks: false`) — a
  whole-share constraint is part of what the trader is learning.

## 4. API surface (exact paths — the UI depends on these)

### Market data — owned by **Agent A**
| Route | Query | Returns |
| --- | --- | --- |
| `GET /api/market/search` | `q` | `Instrument[]` (stocks + crypto, max 12) |
| `GET /api/market/quote` | `symbols` (comma-separated, max 30) | `Quote[]` |
| `GET /api/market/candles` | `symbol`, `range`, `interval?` | `Candle[]` |
| `GET /api/market/profile` | `symbol` | `InstrumentProfile` |
| `GET /api/market/movers` | — | `{ gainers: Quote[]; losers: Quote[]; actives: Quote[]; crypto: Quote[] }` |
| `GET /api/market/status` | — | `{ stock: MarketState; nextOpen: number; nextClose: number }` |

### Trading & portfolio — owned by **Agent B**
| Route | Body / query | Returns |
| --- | --- | --- |
| `GET /api/orders` | `status?`, `limit?` | `Order[]` (newest first) |
| `POST /api/orders` | `PlaceOrderInput` | `{ order: Order; fills: Fill[] }` |
| `DELETE /api/orders/[id]` | — | `Order` (cancelled) |
| `POST /api/orders/preview` | `PlaceOrderInput` | `OrderPreview` (see below) |
| `GET /api/positions` | — | `Position[]` |
| `GET /api/portfolio` | — | `PortfolioSummary` |
| `GET /api/trades` | `limit?` | `Trade[]` |
| `GET /api/analytics` | `benchmark?` | `AnalyticsResponse` |
| `GET /api/watchlist` · `POST` · `DELETE /api/watchlist/[symbol]` | | `WatchlistItem[]` |
| `GET /api/journal` · `POST` · `PATCH/DELETE /api/journal/[id]` | | `JournalEntry[]` |
| `POST /api/engine/tick` | — | `{ filled: Order[]; expired: Order[] }` |
| `GET /api/settings` · `PATCH` | `Partial<TradingSettings>` | `TradingSettings` |
| `POST /api/account/reset` | `{ confirm: true }` | `Account` |

`OrderPreview` (define in `src/lib/engine/types.ts` and re-export):
```ts
interface OrderPreview {
  estimatedPrice: number;      // fill price incl. slippage
  quantity: number;            // resolved from notional if needed
  estimatedCost: number;       // notional incl. fees, signed by side
  estimatedFees: number;
  cashAfter: number;
  buyingPower: number;
  /** Blocking problems — the Submit button stays disabled while non-empty. */
  errors: string[];
  /** Non-blocking coaching, e.g. "this is 45% of your portfolio in one name". */
  warnings: string[];
  marketState: MarketState;
  willQueue: boolean;          // true when it rests until the next open
}
```

## 5. File ownership

```
src/lib/types.ts, db.ts, api.ts, settings.ts, format.ts   LEAD — read-only for agents
src/lib/market/**            + src/app/api/market/**       Agent A
src/lib/engine/**            + src/app/api/{orders,positions,portfolio,
  src/lib/analytics/**         trades,analytics,watchlist,journal,engine,
                               settings,account}/**        Agent B
src/app/layout.tsx, globals.css, src/components/ui/**,
  src/components/shell/**, src/lib/hooks/**, providers      Agent C
src/app/(trade|markets)/**, src/components/trade/**,
  src/components/chart/**                                   Agent D
src/app/(dashboard page|portfolio|analytics|journal|learn)/**,
  src/components/analytics/**, src/components/portfolio/**  Agent E
```

## 6. Design direction (Agent C sets it, D and E consume it)

Audience: one person learning to invest. Bias toward **clarity over density** — this
is not a pro terminal. Every number that matters should be legible at a glance, and
anything jargon-y gets a tooltip explaining it in plain language.

- Dark-first, calm. Not neon. Charts are the brightest thing on screen.
- Green = gain, red = loss, and **never** use those two hues for anything else.
- Tabular figures (`font-variant-numeric: tabular-nums`) on every number column.
- Design tokens as CSS variables in `globals.css`: `--bg`, `--surface`, `--border`,
  `--text`, `--muted`, `--accent`, `--gain`, `--loss`, `--warn`. Tailwind v4 maps
  them with `@theme`, so `text-gain` / `bg-surface` work. `src/lib/format.ts`
  already emits `text-gain` / `text-loss` / `text-muted` — those classes must exist.
- Respect `prefers-reduced-motion`. Keyboard-reachable controls, real focus rings.

## 7. Learning features (why this app exists)

These are requirements, not extras:

- **Order preview** before every submit: cost, fees, resulting cash, and a plain
  warning when a trade concentrates too much in one position.
- **Trade journal**: a rationale field on the order ticket that becomes a journal
  entry, so the trader can review *why* they traded, not just the result.
- **Analytics with coaching**: win rate, profit factor, expectancy, max drawdown,
  Sharpe, and vs-SPY alpha — each with a one-line "what this means" explanation.
- **`/learn`**: short glossary of every metric and order type the app uses.
