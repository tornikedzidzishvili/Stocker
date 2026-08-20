<img src="docs/brand/logo.svg" alt="Stocker" width="230">

**A paper-trading sandbox for learning to invest. Real market data, virtual money.**

You start with a simulated **$5,000**. Prices, charts and fundamentals come live from
the real market; the cash does not. The point is not to pretend you got rich — it is
to build judgement. Research something, write down *why* you are buying it, place the
order, and then let the analytics tell you whether your reasoning actually held up.

Most trading simulators show you a number going up. Stocker is built around the
question underneath that: **would you have been better off just buying the index?**

![Dashboard](docs/screenshots/dashboard.png)

---

## Quick start

```bash
git clone https://github.com/tornikedzidzishvili/Stocker.git
cd Stocker
npm install
npm run dev
```

Open <http://localhost:3100>. That's it.

**No API keys. No signup. No cloud account.** Market data comes from public endpoints
(Yahoo Finance for stocks and ETFs, Binance for crypto), and everything you do is
stored in a local SQLite file at `data/stocker.db`. Nothing leaves your machine.

Requires **Node 22+** (built and tested on Node 24). The database uses Node's built-in
`node:sqlite`, so there is no native compilation step and nothing to go wrong on
Windows.

---

## What's inside

### Research before you buy

Search any US stock, ETF or major crypto. Real candlestick history, day stats and
fundamentals. The chart is the brightest thing on the screen because it should be.

![Instrument detail](docs/screenshots/instrument.png)

### An order ticket that makes you think

Market, limit, stop and stop-limit orders. Every order is previewed before it goes:
the fill price, the fees, and what your cash actually looks like afterwards.

Two things make this different from a broker's ticket. First, the labels are honest —
"Cash if this fills" and "Buying power now" are different numbers and the app says so.
Second, there's a **rationale field**, and what you write there becomes a journal entry.

![Order ticket](docs/screenshots/trade.png)

### Analytics that admit what they don't know

Equity curve against SPY, win rate, profit factor, expectancy, max drawdown, Sharpe
and Sortino, per-symbol contribution — each with a plain-language explanation of what
it means.

Crucially, **a metric that cannot exist yet says so** instead of showing a confident
zero. One day of history does not produce a Sharpe ratio, and the app will tell you
that rather than invent one.

![Analytics](docs/screenshots/analytics.png)

### Your positions, marked live

![Portfolio](docs/screenshots/portfolio.png)

### A journal that closes the loop

What you thought before the trade, sitting next to what the trade actually did. This
is the part that turns a gambling habit into a learning one.

![Journal](docs/screenshots/journal.png)

### A glossary, and an honest list of limitations

Every term the app uses, explained — plus a straight account of what the simulation
does *not* model.

![Learn](docs/screenshots/learn.png)

---

## How the simulation behaves

Deliberately realistic where realism teaches something, forgiving elsewhere.

- **Market hours are enforced.** US stocks trade 09:30–16:00 ET, Mon–Fri, excluding
  holidays (including early closes). An order placed outside those hours is *queued*,
  not rejected, and fills at the next open — what a real broker does. Crypto is 24/7.
- **Orders fill whenever the server is running, tab or no tab.** A background worker
  (`src/instrumentation.ts` + `src/lib/engine/worker.ts`) ticks every ~45s so a queued
  market order fills at the open even if nobody has the app open. If the *server itself*
  was down when a session opened, that order is caught up at the real historical opening
  price the next time it runs, rather than silently expired — see "What is not modelled"
  below for the one gap that's left. Set `STOCKER_WORKER=0` to disable it.
- **Trading costs are charged.** $0 commission on stocks, but market orders fill with
  0.03% slippage against you. Crypto pays 0.10%. Small per trade, brutal in aggregate
  — which is exactly the lesson.
- **Long only, cash only.** No margin, no shorting. You cannot spend the same dollar
  twice: a resting buy order reserves its cash until it fills or is cancelled.
- **Whole shares** for stocks by default; crypto is fractional. Working out how many
  shares you can afford is a real skill, and fractional shares hide it.

All of it is configurable in Settings if you want a different sandbox.

### What is *not* modelled

There is no order book, so your order never moves the price and never partially fills
because nobody was selling. No dividends, no stock splits, no options, no taxes. Data
can be delayed by a few minutes. The background worker only runs while the Next server
itself is up — if you close the terminal or shut the machine down, an order queued for
an open it then misses is caught up at that session's real opening price the next time
the server runs, not filled the instant the market actually opened.

Treat a great result here as evidence about your process, not a prediction about your
bank account.

---

## Architecture

Next.js 16 (App Router) · React 19 · TypeScript strict · Tailwind v4 ·
`node:sqlite` · TanStack Query · lightweight-charts · Recharts.

```
src/
  lib/
    types.ts        shared type contract every layer agrees on
    db.ts           SQLite schema, migrations, $5,000 seed
    market/         Yahoo + Binance fetchers, caching, market-hours logic
    engine/         order validation, fills, positions, cash ledger
    analytics/      performance metrics and coaching insights
    hooks/          client data hooks (TanStack Query)
  app/
    api/            JSON API — every response is ApiResponse<T>
    ...             dashboard, markets, trade, portfolio, analytics, journal, learn
  components/       design system (ui/, shell/) and feature UI
docs/
  CONTRACTS.md      API surface, cost model, conventions
  DESIGN-SYSTEM.md  tokens, components, hooks — read this before touching UI
```

Two rules hold the codebase together:

1. **`src/lib/types.ts` is the contract.** Every layer imports from it. Don't redefine
   types locally.
2. **Every `/api` route returns `ApiResponse<T>`** via the helpers in `src/lib/api.ts`.

---

## Contributing

Contributions are welcome, and the project is set up to make them easy to verify.

**Before you start:** read `docs/CONTRACTS.md` for the API surface and cost model. If
you're touching UI, read `docs/DESIGN-SYSTEM.md` — it opens with a table called *"Four
things that compile but do not work"*, each of which cost somebody real debugging time.
There's also a live component reference at `/design` when the dev server is running.

**Checks:**

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 3100 |
| `npm run build` | Production build |
| `npm run typecheck` | TypeScript, strict, no emit |
| `npm run test:market` | Market hours, DST, holidays, early closes, symbol parsing |
| `npm run test:analytics` | Metric maths against hand-computed fixtures |
| `npm run db:reset` | Wipe trades, restart at $5,000 (backs up first) |

The trading-engine suites are **not** npm scripts on purpose. They create and reset a
database, so they refuse to run from the repo root rather than risk touching your real
trading history. Run them from an empty directory:

```bash
mkdir /tmp/stocker-test && cd /tmp/stocker-test
node --import file:///<repo>/scripts/lib/alias-loader.mjs <repo>/scripts/test-engine.mjs
node --import file:///<repo>/scripts/lib/alias-loader.mjs <repo>/scripts/test-notes.mjs
```

Pointing them at a running server additionally requires `--target=<url>` **and**
`--confirm-destructive`, because that path resets whatever account it finds.

**What a good PR looks like:**

- `npm run typecheck` and `npm run build` clean.
- If you touched the engine or analytics, the relevant suite passes — and if you
  changed behaviour, the suite covers the new behaviour.
- If you touched UI, you actually loaded the page in a browser, in **both themes**, and
  checked the console. Typecheck cannot catch a hydration error or a silently
  swallowed class.
- Money maths rounds to cents when persisting. Never persist floating dust.
- No fabricated data anywhere in the UI. If a number cannot be known, say why it
  cannot be known. This is a tool about money; a confident-looking placeholder is worse
  than a blank.

**Good first issues:** dividend handling; a proper order-book fill model; catch-up fill
support for limit/stop orders (currently market-only — see `src/lib/engine/catchup.ts`
for why that's a narrower, deliberately conservative choice); CSV export of trade
history; additional data providers behind the existing `src/lib/market` facade.

---

## Disclaimer

This is a learning tool. It is not a broker, not investment advice, and not a backtester.

Market data comes from free public endpoints: some quotes are delayed, the endpoints
are unofficial and can change or rate-limit without notice, and the app falls back to
the last cached price when an upstream call fails. Fills are simulated against the last
traded price with a simple slippage model. A strategy that works in this sandbox has
not been proven anywhere.

MIT licensed.
