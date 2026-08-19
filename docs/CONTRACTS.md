# Stocker — architecture & API reference

Paper-trading sandbox. Real market data, virtual $5,000. Goal: **learn to invest**,
mainly in stocks. Single local user, no auth.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript strict · Tailwind v4 ·
`node:sqlite` (built into Node 24, no native build) · lightweight-charts v5 (price
charts) · Recharts (analytics charts) · TanStack Query v5 (client data) · lucide-react.

Run: `npm run dev` → http://localhost:3100. Verify with `npm run typecheck`.

---

## 1. Non-negotiable rules

1. **`src/lib/types.ts` is the contract.** Import types from `@/lib/types`. Do not
   redefine them locally. Changing an existing field breaks other layers — treat it
   as append-mostly, and check every consumer before altering one.
2. Every `/api` route returns `ApiResponse<T>` via the helpers in `@/lib/api`
   (`ok()`, `fail()`, `handle()`). Never return a bare object.
3. Server-only modules (anything importing `@/lib/db`) must never be imported by a
   `"use client"` component. Client components talk to the app only through `/api`.
4. TypeScript strict. No `any` (use `unknown` + narrowing). No non-null `!` on
   upstream API data — validate it.
5. Money maths: round to cents with `Math.round(x * 100) / 100` when persisting cash.
   Never persist floating dust.
6. Comment *why*, not *what*. Match the tone of `src/lib/db.ts`.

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

### Market data (`src/lib/market`)
| Route | Query | Returns |
| --- | --- | --- |
| `GET /api/market/search` | `q` | `Instrument[]` (stocks + crypto, max 12) |
| `GET /api/market/quote` | `symbols` (comma-separated, max 30) | `Quote[]` |
| `GET /api/market/candles` | `symbol`, `range`, `interval?` | `Candle[]` |
| `GET /api/market/profile` | `symbol` | `InstrumentProfile` |
| `GET /api/market/movers` | — | `{ gainers: Quote[]; losers: Quote[]; actives: Quote[]; crypto: Quote[] }` |
| `GET /api/market/status` | — | `{ stock: MarketState; nextOpen: number; nextClose: number }` |

### Trading, portfolio & analytics (`src/lib/engine`, `src/lib/analytics`)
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

`OrderPreview` is defined in `src/lib/engine/types.ts`:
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

## 5. Module map

```
src/lib/types.ts      shared type contract - every layer imports from here
src/lib/db.ts         SQLite schema, migrations, $5,000 seed
src/lib/api.ts        ApiResponse envelope helpers (ok / fail / handle)
src/lib/settings.ts   cost model defaults, user-editable
src/lib/format.ts     display formatting + cn(); pnlColor() emits text-gain/loss

src/lib/market/**     Yahoo + Binance fetchers, caching, market-hours logic
src/lib/engine/**     order validation, fills, positions, cash ledger, matching
src/lib/analytics/**  performance metrics and coaching insights
src/lib/hooks/**      TanStack Query hooks; the only way client code reaches the API

src/app/api/**        JSON API; every route returns ApiResponse<T>
src/app/**            pages: dashboard, markets, trade, portfolio, analytics,
                      journal, learn (plus /design, a live component reference)
src/components/ui/**      design-system primitives
src/components/shell/**   app frame, nav, account strip, symbol search
src/components/{trade,chart,analytics,portfolio}/**   feature UI
```

Anything importing `src/lib/db.ts` is server-only and must never be pulled into a
`"use client"` component. Client code talks to the app through `/api` and the hooks.

## 6. Design direction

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
