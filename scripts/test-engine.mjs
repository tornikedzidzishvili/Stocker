#!/usr/bin/env node
/**
 * Integration test for the trading engine, portfolio accounting and money
 * math — real SQLite, real fills, real live quotes from the market
 * facade in src/lib/market, nothing mocked.
 *
 * ⚠️  FOOTGUN THIS SCRIPT USED TO BE: it opens with an unconditional
 * account reset. Once someone is actually trading in this app, running the
 * old version against their real server would silently wipe their entire
 * trading history — every position, every closed trade, the whole equity
 * curve. That is the one piece of data in this project that can't be
 * regenerated. So:
 *
 * DEFAULT (no flags) = fully isolated. Creates a brand-new, throwaway
 * $5,000 account in a scratch SQLite file and calls the real engine
 * functions (`placeOrder`, `tick`, ...) directly — no server, no HTTP, and
 * it is IMPOSSIBLE for this mode to touch a real user's data, because it
 * never opens their `data/stocker.db` at all. Safe to run anytime.
 *
 * OPT-IN (both flags required) = talks to a real running server over HTTP
 * instead, which DOES reset whatever account is live on that server:
 *   node --import ./scripts/lib/alias-loader.mjs scripts/test-engine.mjs \
 *     --target=http://localhost:3100 --confirm-destructive
 * Only do this against a server you (or whoever owns it) have explicitly
 * agreed can be reset right now.
 *
 * Usage (isolated, default):
 *   node --import ./scripts/lib/alias-loader.mjs scripts/test-engine.mjs
 */

import path from "node:path";
import { placeOrder, cancelOrder, listOrders } from "@/lib/engine/orders";
import { tick } from "@/lib/engine/matching";
import { resetAccount } from "@/lib/engine/account";
import { getPortfolioSummary } from "@/lib/engine/portfolio";
import { getLivePositions, applyBuyFill, applySellFill, getPositionRow } from "@/lib/engine/positions";
import { listTrades } from "@/lib/engine/trades";
import { createJournalEntry, listJournal } from "@/lib/engine/journal";
import { etDateString } from "@/lib/engine/snapshot";
import { getQuotes, getCandles } from "@/lib/market";
import { nextClose, nextOpen } from "@/lib/market/hours";
import { getDb, newId, transaction } from "@/lib/db";
import { ValidationError } from "@/lib/engine/errors";

const args = process.argv.slice(2);
const targetArg = args.find((a) => a.startsWith("--target="));
const confirmDestructive = args.includes("--confirm-destructive");
const TARGET = targetArg ? targetArg.slice("--target=".length) : null;

if (TARGET && !confirmDestructive) {
  console.error(`Refusing to run against ${TARGET} without --confirm-destructive.`);
  console.error("This mode resets whatever trading account lives on that server. Add the flag only once that's confirmed OK.");
  process.exit(1);
}
if (!TARGET && confirmDestructive) {
  console.error("--confirm-destructive has no effect without --target=<url> (isolated mode never touches a real account).");
  process.exit(1);
}
const ISOLATED = !TARGET;

if (ISOLATED && path.resolve(process.cwd()) === path.resolve(import.meta.dirname, "..")) {
  console.error("Refusing isolated mode from the repo root — this would create/touch the real data/stocker.db.");
  console.error("cd to an empty scratch directory first (isolated mode creates <cwd>/data/stocker.db there).");
  process.exit(1);
}

let passed = 0;
let failed = 0;
const failures = [];

function assert(cond, msg) {
  if (cond) {
    passed++;
    console.log(`  PASS  ${msg}`);
  } else {
    failed++;
    failures.push(msg);
    console.log(`  FAIL  ${msg}`);
  }
}

function close(a, b, eps, msg) {
  assert(Math.abs(a - b) <= eps, `${msg} (expected ~${b}, got ${a})`);
}

/** Wraps a value/thrown-ValidationError pair in the same {status,json} shape the HTTP driver returns. */
function ok(data, status = 200) {
  return { status, json: { ok: true, data } };
}
function fail(error, status = 400) {
  return { status, json: { ok: false, error } };
}

/**
 * Isolated driver: routes the exact same paths the HTTP driver below
 * handles, but calls the real engine functions in-process against the
 * scratch DB `getDb()` resolves relative to `process.cwd()`.
 */
async function isolatedCall(method, path_, body) {
  const [route, query] = path_.split("?");
  const qp = new URLSearchParams(query ?? "");

  try {
    if (method === "POST" && route === "/api/account/reset") return ok(resetAccount());
    if (method === "POST" && route === "/api/orders") return ok(await placeOrder(body));
    if (method === "POST" && route === "/api/engine/tick") return ok(await tick());
    if (method === "DELETE" && route.startsWith("/api/orders/")) return ok(cancelOrder(route.split("/").pop()));
    if (method === "GET" && route === "/api/orders") {
      const limit = qp.get("limit") ? Number(qp.get("limit")) : undefined;
      return ok(listOrders(qp.get("status") ?? undefined, limit));
    }
    if (method === "GET" && route === "/api/portfolio") return ok(await getPortfolioSummary());
    if (method === "GET" && route === "/api/positions") return ok(await getLivePositions(getDb()));
    if (method === "GET" && route === "/api/trades") {
      const limit = qp.get("limit") ? Number(qp.get("limit")) : undefined;
      return ok(listTrades(limit));
    }
    if (method === "GET" && route === "/api/market/quote") return ok(await getQuotes((qp.get("symbols") ?? "").split(",")));
    if (method === "GET" && route === "/api/journal") return ok(listJournal());
    if (method === "POST" && route === "/api/journal") {
      createJournalEntry(body);
      return ok(listJournal());
    }
    throw new Error(`isolatedCall: no route for ${method} ${path_}`);
  } catch (err) {
    if (err instanceof ValidationError) return fail(err.message, 400);
    return fail(err instanceof Error ? err.message : String(err), 500);
  }
}

async function httpCall(method, path_, body) {
  const res = await fetch(`${TARGET}${path_}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, json };
}

const call = ISOLATED ? isolatedCall : httpCall;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Inserts a `pending` market order directly, bypassing `placeOrder`, so its
 * `created_at` can be backdated — the only way to deterministically test
 * `tick()`'s catch-up/expiry decision without waiting real hours for a
 * session to close. Isolated-mode-only fixture helper.
 */
function insertRawOrder({ symbol, side = "buy", quantity, createdAt }) {
  const db = getDb();
  const id = newId("ord");
  db.prepare(
    `INSERT INTO orders
       (id, symbol, asset_class, side, type, time_in_force, quantity, limit_price, stop_price,
        status, filled_quantity, average_fill_price, fees, status_reason, note, created_at, updated_at)
     VALUES (?, ?, 'stock', ?, 'market', 'day', ?, NULL, NULL, 'pending', 0, NULL, 0, NULL, NULL, ?, ?)`,
  ).run(id, symbol, side, quantity, createdAt, createdAt);
  return id;
}

function getOrderRow(id) {
  return getDb().prepare("SELECT * FROM orders WHERE id = ?").get(id);
}

async function findOrder(id) {
  const { json } = await call("GET", "/api/orders?limit=200");
  return json.data.find((o) => o.id === id);
}

async function main() {
  console.log(ISOLATED ? `Testing in isolated mode: ${process.cwd()}\\data\\stocker.db\n` : `Testing against ${TARGET} (--confirm-destructive acknowledged)\n`);

  // -------------------------------------------------------------------
  console.log("== reset account ==");
  let r = await call("POST", "/api/account/reset", { confirm: true });
  assert(r.json.ok, "reset succeeds");
  assert(r.json.data.cash === 5000, `starts at $5000 cash (got ${r.json.data.cash})`);
  assert(r.json.data.reservedCash === 0, "reservedCash starts at 0");

  // -------------------------------------------------------------------
  console.log("\n== insufficient-cash rejection ==");
  r = await call("POST", "/api/orders", { symbol: "BTC-USD", side: "buy", type: "market", notional: 1_000_000 });
  assert(r.status === 400, `rejects with 400 (got ${r.status})`);
  assert(!r.json.ok, "response is ok:false");
  assert(/buying power|insufficient/i.test(r.json.error ?? ""), `error message explains why (got: "${r.json.error}")`);

  let portfolio = (await call("GET", "/api/portfolio")).json.data;
  assert(portfolio.cash === 5000, "cash unchanged after a rejected order");

  // -------------------------------------------------------------------
  console.log("\n== resting limit order reserves cash, cancel releases it ==");
  const quoteRes = await call("GET", "/api/market/quote?symbols=AAPL");
  const aaplPrice = quoteRes.json.data[0]?.price;
  assert(typeof aaplPrice === "number" && aaplPrice > 0, `got a live AAPL quote (price=${aaplPrice})`);

  const farLimitPrice = Math.round(aaplPrice * 0.5 * 100) / 100; // deliberately uncrossable
  r = await call("POST", "/api/orders", {
    symbol: "AAPL",
    side: "buy",
    type: "limit",
    quantity: 1,
    limitPrice: farLimitPrice,
    timeInForce: "gtc",
  });
  assert(r.json.ok, `limit order accepted (${r.json.ok ? "" : r.json.error})`);
  const restingOrder = r.json.data.order;
  assert(restingOrder.status === "pending", `limit order rests as pending (status=${restingOrder.status})`);
  assert(r.json.data.fills.length === 0, "no fill produced at placement");

  let afterReserve = (await call("GET", "/api/portfolio")).json.data;
  assert(afterReserve.reservedCash > 0, `reservedCash grew (got ${afterReserve.reservedCash})`);
  assert(afterReserve.cash === 5000, "cash itself untouched by a reservation (only reservedCash moves)");

  r = await call("DELETE", `/api/orders/${restingOrder.id}`);
  assert(r.json.ok && r.json.data.status === "cancelled", "cancel succeeds, status -> cancelled");

  let afterCancel = (await call("GET", "/api/portfolio")).json.data;
  assert(afterCancel.reservedCash === 0, `reservedCash released back to 0 (got ${afterCancel.reservedCash})`);
  assert(afterCancel.cash === 5000, "cash still untouched after cancel");

  // -------------------------------------------------------------------
  console.log("\n== buy-stop rests, then fills via a real tick against live prices ==");
  const ethQuote = (await call("GET", "/api/market/quote?symbols=ETH-USD")).json.data[0];
  assert(ethQuote && ethQuote.price > 0, `got a live ETH-USD quote (price=${ethQuote?.price})`);
  // A 5bp buffer above the current price: too small to already be crossed,
  // small enough that normal crypto volatility should cross it within the
  // poll window below.
  const stopPrice = Math.round(ethQuote.price * 1.0005 * 100) / 100;
  r = await call("POST", "/api/orders", {
    symbol: "ETH-USD",
    side: "buy",
    type: "stop",
    notional: 40,
    stopPrice,
    timeInForce: "gtc",
  });
  assert(r.json.ok, `buy-stop accepted (${r.json.ok ? "" : r.json.error})`);
  let stopOrder = r.json.data.order;
  const stopOrderId = stopOrder.id;
  assert(stopOrder.status === "pending", `buy-stop rests as pending at placement (status=${stopOrder.status}, stop=${stopPrice}, ref=${ethQuote.price})`);

  console.log(`  ... polling /api/engine/tick against live ETH-USD prices (stop=${stopPrice}) for up to 60s`);
  let filledViaTick = false;
  for (let i = 0; i < 20 && !filledViaTick; i++) {
    await sleep(3000);
    await call("POST", "/api/engine/tick");
    const current = await findOrder(stopOrderId);
    if (current?.status === "filled") {
      filledViaTick = true;
      stopOrder = current;
    }
  }
  if (filledViaTick) {
    assert(true, `buy-stop filled via tick (avgFillPrice=${stopOrder.averageFillPrice}, fees=${stopOrder.fees})`);
  } else {
    console.log("  NOTE  ETH-USD didn't move 5bp in 60s of live trading — buy-stop still pending.");
    console.log("        Cancelling it and falling back to a market buy so the sell tests below have a position.");
    await call("DELETE", `/api/orders/${stopOrderId}`);
  }

  // Ensure there's a position to run the sell tests against either way.
  let positions = (await call("GET", "/api/positions")).json.data;
  let ethPosition = positions.find((p) => p.symbol === "ETH-USD");
  if (!ethPosition) {
    r = await call("POST", "/api/orders", { symbol: "ETH-USD", side: "buy", type: "market", notional: 40 });
    assert(r.json.ok && r.json.data.order.status === "filled", "fallback market buy fills immediately");
    positions = (await call("GET", "/api/positions")).json.data;
    ethPosition = positions.find((p) => p.symbol === "ETH-USD");
  }
  assert(!!ethPosition, `have an ETH-USD position to sell against (qty=${ethPosition?.quantity})`);

  // -------------------------------------------------------------------
  console.log("\n== oversell rejection ==");
  r = await call("POST", "/api/orders", { symbol: "ETH-USD", side: "sell", type: "market", quantity: ethPosition.quantity * 100 });
  assert(r.status === 400, `oversell rejected with 400 (got ${r.status})`);
  assert(/hold|available/i.test(r.json.error ?? ""), `error explains the oversell (got: "${r.json.error}")`);

  // -------------------------------------------------------------------
  console.log("\n== sell partial -> writes a trades row, position shrinks ==");
  const cashBeforePartial = (await call("GET", "/api/portfolio")).json.data.cash;
  const sellQty = Math.round((ethPosition.quantity / 2) * 1e8) / 1e8;
  r = await call("POST", "/api/orders", { symbol: "ETH-USD", side: "sell", type: "market", quantity: sellQty });
  assert(r.json.ok && r.json.data.order.status === "filled", `partial sell fills (${r.json.ok ? "" : r.json.error})`);
  const partialFill = r.json.data.fills[0];

  let trades = (await call("GET", "/api/trades?limit=5")).json.data;
  const partialTrade = trades.find((t) => t.symbol === "ETH-USD" && Math.abs(t.quantity - sellQty) < 1e-6);
  assert(!!partialTrade, "a trades row exists for the partial close");
  const expectedPartialPnl = Math.round((partialFill.price * sellQty - partialFill.fees - ethPosition.averageCost * sellQty) * 100) / 100;
  close(partialTrade.realizedPnl, expectedPartialPnl, 0.02, `partial-close realized P&L matches hand calc (${expectedPartialPnl})`);

  positions = (await call("GET", "/api/positions")).json.data;
  const remainingPosition = positions.find((p) => p.symbol === "ETH-USD");
  assert(!!remainingPosition, "position still open after a partial sell");
  close(remainingPosition.quantity, ethPosition.quantity - sellQty, 1e-6, "remaining quantity is qty - soldQty");
  assert(remainingPosition.averageCost === ethPosition.averageCost, "average cost unchanged by a partial sell");

  const cashAfterPartial = (await call("GET", "/api/portfolio")).json.data.cash;
  const expectedCashDelta = Math.round((partialFill.price * sellQty - partialFill.fees) * 100) / 100;
  close(cashAfterPartial - cashBeforePartial, expectedCashDelta, 0.02, "cash increased by proceeds minus fees");

  // -------------------------------------------------------------------
  console.log("\n== sell full -> closes the position, second trades row ==");
  r = await call("POST", "/api/orders", { symbol: "ETH-USD", side: "sell", type: "market", quantity: remainingPosition.quantity });
  assert(r.json.ok && r.json.data.order.status === "filled", `full sell fills (${r.json.ok ? "" : r.json.error})`);
  const finalFill = r.json.data.fills[0];

  positions = (await call("GET", "/api/positions")).json.data;
  assert(!positions.some((p) => p.symbol === "ETH-USD"), "position fully closed and removed");

  trades = (await call("GET", "/api/trades?limit=5")).json.data;
  const closingTrades = trades.filter((t) => t.symbol === "ETH-USD");
  assert(closingTrades.length >= 2, `two trades rows exist for the ETH-USD round trip (found ${closingTrades.length})`);
  const finalTrade = closingTrades.find((t) => Math.abs(t.quantity - remainingPosition.quantity) < 1e-6);
  const expectedFinalPnl = Math.round((finalFill.price * remainingPosition.quantity - finalFill.fees - remainingPosition.averageCost * remainingPosition.quantity) * 100) / 100;
  close(finalTrade.realizedPnl, expectedFinalPnl, 0.02, `final-close realized P&L matches hand calc (${expectedFinalPnl})`);

  // -------------------------------------------------------------------
  console.log("\n== entry/exit notes: buy note flows through to trades.entryNote ==");
  r = await call("POST", "/api/orders", {
    symbol: "SOL-USD",
    side: "buy",
    type: "market",
    notional: 20,
    note: "Entering on strong relative volume vs BTC",
  });
  assert(r.json.ok && r.json.data.order.status === "filled", `SOL-USD buy with a note fills (${r.json.ok ? "" : r.json.error})`);

  positions = (await call("GET", "/api/positions")).json.data;
  let solPosition = positions.find((p) => p.symbol === "SOL-USD");
  assert(!!solPosition, "SOL-USD position opened");

  const trimQty = Math.round((solPosition.quantity / 2) * 1e8) / 1e8;
  r = await call("POST", "/api/orders", { symbol: "SOL-USD", side: "sell", type: "market", quantity: trimQty, note: "Trimming into resistance" });
  assert(r.json.ok, `partial SOL-USD sell with an exit note fills (${r.json.ok ? "" : r.json.error})`);

  trades = (await call("GET", "/api/trades?limit=5")).json.data;
  let solTrade = trades.find((t) => t.symbol === "SOL-USD");
  assert(solTrade?.entryNote === "Entering on strong relative volume vs BTC", `trade carries the buy's entry note (got: "${solTrade?.entryNote}")`);
  assert(solTrade?.exitNote === "Trimming into resistance", `trade carries the sell's exit note (got: "${solTrade?.exitNote}")`);

  console.log("\n== entry/exit notes: averaging up combines notes, doesn't overwrite ==");
  r = await call("POST", "/api/orders", { symbol: "SOL-USD", side: "buy", type: "market", notional: 10, note: "Adding on the dip" });
  assert(r.json.ok, `averaging-up buy fills (${r.json.ok ? "" : r.json.error})`);

  positions = (await call("GET", "/api/positions")).json.data;
  solPosition = positions.find((p) => p.symbol === "SOL-USD");
  assert(!!solPosition, "SOL-USD position still open after averaging up");

  r = await call("POST", "/api/orders", { symbol: "SOL-USD", side: "sell", type: "market", quantity: solPosition.quantity, note: "Final exit" });
  assert(r.json.ok && r.json.data.order.status === "filled", `final SOL-USD sell fills (${r.json.ok ? "" : r.json.error})`);

  trades = (await call("GET", "/api/trades?limit=5")).json.data;
  const combinedTrade = trades.find((t) => t.symbol === "SOL-USD" && t.exitNote === "Final exit");
  const expectedCombined = "Entering on strong relative volume vs BTC\n---\nAdding on the dip";
  assert(combinedTrade?.entryNote === expectedCombined, `averaging up appends rather than overwrites (got: "${combinedTrade?.entryNote}")`);

  positions = (await call("GET", "/api/positions")).json.data;
  assert(!positions.some((p) => p.symbol === "SOL-USD"), "SOL-USD position fully closed");

  console.log("\n== entry/exit notes: re-opening after a full close starts fresh ==");
  r = await call("POST", "/api/orders", { symbol: "SOL-USD", side: "buy", type: "market", notional: 15, note: "New thesis after the close" });
  assert(r.json.ok, `re-opening SOL-USD buy fills (${r.json.ok ? "" : r.json.error})`);
  positions = (await call("GET", "/api/positions")).json.data;
  solPosition = positions.find((p) => p.symbol === "SOL-USD");
  r = await call("POST", "/api/orders", { symbol: "SOL-USD", side: "sell", type: "market", quantity: solPosition.quantity });
  assert(r.json.ok, `closing the re-opened SOL-USD position fills (${r.json.ok ? "" : r.json.error})`);
  trades = (await call("GET", "/api/trades?limit=5")).json.data;
  const reopenedTrade = trades.find((t) => t.symbol === "SOL-USD" && t.entryNote === "New thesis after the close");
  assert(!!reopenedTrade, "re-opened position's trade carries ONLY the new note, not the old combined one");

  console.log("\n== entry/exit notes: a note-less round trip still produces null, not a crash ==");
  r = await call("POST", "/api/orders", { symbol: "ADA-USD", side: "buy", type: "market", notional: 10 });
  assert(r.json.ok, `note-less ADA-USD buy fills (${r.json.ok ? "" : r.json.error})`);
  positions = (await call("GET", "/api/positions")).json.data;
  const adaPosition = positions.find((p) => p.symbol === "ADA-USD");
  r = await call("POST", "/api/orders", { symbol: "ADA-USD", side: "sell", type: "market", quantity: adaPosition.quantity });
  assert(r.json.ok, `note-less ADA-USD sell fills (${r.json.ok ? "" : r.json.error})`);
  trades = (await call("GET", "/api/trades?limit=5")).json.data;
  const adaTrade = trades.find((t) => t.symbol === "ADA-USD");
  assert(adaTrade?.entryNote === null, `note-less buy -> entryNote is null, not undefined/crash (got: ${JSON.stringify(adaTrade?.entryNote)})`);
  assert(adaTrade?.exitNote === null, `note-less sell -> exitNote is null (got: ${JSON.stringify(adaTrade?.exitNote)})`);

  // -------------------------------------------------------------------
  console.log("\n== running totals sanity ==");
  const finalPortfolio = (await call("GET", "/api/portfolio")).json.data;
  // By this point the entry/exit-notes section above has also traded
  // SOL-USD and ADA-USD, so reconcile against *every* trade this run
  // produced, not just the ETH-USD pair from earlier.
  const allTrades = (await call("GET", "/api/trades?limit=50")).json.data;
  const totalRealized = Math.round(allTrades.reduce((sum, t) => sum + t.realizedPnl, 0) * 100) / 100;
  close(finalPortfolio.realizedPnl, totalRealized, 0.02, `PortfolioSummary.realizedPnl matches sum of all trades this run (${totalRealized})`);
  close(finalPortfolio.totalEquity, finalPortfolio.cash, 0.01, "no open positions left, so totalEquity == cash");
  close(finalPortfolio.totalPnl, finalPortfolio.totalEquity - 5000, 0.01, "totalPnl == equity - starting capital");

  // -------------------------------------------------------------------
  console.log("\n== account reset: clears order-linked journal entries, keeps hand-written ones ==");
  // Auto-created (order_id set) — buying with a note is the only way to
  // produce one of these, same as every other note test in this file.
  r = await call("POST", "/api/orders", { symbol: "ADA-USD", side: "buy", type: "market", notional: 10, note: "Auto-linked entry for the reset test" });
  assert(r.json.ok, `order-with-note fills, auto-creating a linked journal entry (${r.json.ok ? "" : r.json.error})`);

  // Hand-written (order_id null) — created directly via the journal API, not from an order.
  r = await call("POST", "/api/journal", { title: "My own thinking, not tied to any order", body: "Reset must not delete this." });
  assert(r.json.ok, `hand-written journal entry created (${r.json.ok ? "" : r.json.error})`);

  const beforeReset = (await call("GET", "/api/journal")).json.data;
  const linkedBefore = beforeReset.find((e) => e.title === "Auto-linked entry for the reset test" || e.orderId != null);
  const handwrittenBefore = beforeReset.find((e) => e.title === "My own thinking, not tied to any order");
  assert(!!linkedBefore && linkedBefore.orderId != null, "order-linked entry exists pre-reset, with orderId set");
  assert(!!handwrittenBefore && handwrittenBefore.orderId === null, "hand-written entry exists pre-reset, with orderId null");

  await call("POST", "/api/account/reset", { confirm: true });

  const afterReset = (await call("GET", "/api/journal")).json.data;
  assert(!afterReset.some((e) => e.orderId != null), `every order-linked entry is gone after reset (${afterReset.filter((e) => e.orderId != null).length} remain)`);
  assert(afterReset.some((e) => e.title === "My own thinking, not tied to any order"), "the hand-written entry survived the reset");
  assert(afterReset.length === beforeReset.filter((e) => e.orderId == null).length, `only order-linked entries were removed (before: ${beforeReset.length}, after: ${afterReset.length})`);

  // -------------------------------------------------------------------
  if (ISOLATED) {
    console.log("\n== catch-up fills for orders that missed their session ==");
    // Needs direct order insertion (to backdate created_at) and an injected
    // clock (tick(at) — see matching.ts), so this only runs in isolated
    // mode. created_at is picked ~7 real days back so real historical daily
    // candles exist for it (getCandles' "1M" lookback is relative to *now*,
    // not to the backdated created_at), while the grace-window decision
    // itself is driven entirely by the injected `at`, not real time — so
    // which branch (fill / stale-expire / unresolvable) fires is fully
    // deterministic regardless of when this suite actually runs.
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    // 13:00 UTC is 08:00-09:00 ET depending on DST — inside the 04:00-09:30
    // ET pre-market window either way, matching the reported bug's timing.
    const preMarketCreatedAt = Date.UTC(sevenDaysAgo.getUTCFullYear(), sevenDaysAgo.getUTCMonth(), sevenDaysAgo.getUTCDate(), 13, 0, 0);
    const sessionCloseTs = nextClose(new Date(preMarketCreatedAt));
    const sessionOpenTs = nextOpen(new Date(preMarketCreatedAt));
    const sessionDateKey = etDateString(sessionOpenTs);
    console.log(`  session under test: ${sessionDateKey} (close ${new Date(sessionCloseTs).toISOString()})`);

    // Ground truth, fetched independently of the engine, to check the fill against.
    const candles = await getCandles("AAPL", "1M", "1d");
    const sessionCandle = candles.find((c) => etDateString(c.time * 1000) === sessionDateKey);
    assert(!!sessionCandle, `have a real historical daily candle for AAPL on ${sessionDateKey} to check the fill against`);

    console.log("\n  -- catches up at the session open --");
    const cashBeforeCatchup = (await call("GET", "/api/portfolio")).json.data.cash;
    const fillOrderId = insertRawOrder({ symbol: "AAPL", quantity: 3, createdAt: preMarketCreatedAt });
    await tick(sessionCloseTs + 60 * 60 * 1000); // 1h after close — well inside the 24h grace window
    const filledOrder = getOrderRow(fillOrderId);
    assert(filledOrder.status === "filled", `order fills via catch-up (status=${filledOrder.status}, reason="${filledOrder.status_reason}")`);
    assert(/caught up/i.test(filledOrder.status_reason ?? ""), `status_reason explains the catch-up (got: "${filledOrder.status_reason}")`);
    if (sessionCandle) {
      const expectedFillPrice = Math.round(sessionCandle.open * 1.0003 * 100) / 100; // 0.03% slippage against a buy
      close(filledOrder.average_fill_price, expectedFillPrice, 0.02, `fill price is the session's real open plus slippage (open=${sessionCandle.open})`);
    }

    const positionsAfterCatchup = (await call("GET", "/api/positions")).json.data;
    const aaplPosition = positionsAfterCatchup.find((p) => p.symbol === "AAPL");
    assert(!!aaplPosition && aaplPosition.quantity === 3, `AAPL position opened from the catch-up fill (qty=${aaplPosition?.quantity})`);
    const expectedCost = Math.round((filledOrder.average_fill_price * 3 + filledOrder.fees) * 100) / 100;
    close(aaplPosition.averageCost * 3, expectedCost, 0.02, "position cost basis matches fill price + fees to the cent");

    const cashAfterCatchup = (await call("GET", "/api/portfolio")).json.data.cash;
    close(cashBeforeCatchup - cashAfterCatchup, expectedCost, 0.02, "cash moved by exactly fill notional + fees, to the cent");

    console.log("\n  -- too stale: expires instead of catching up --");
    const staleOrderId = insertRawOrder({ symbol: "MSFT", quantity: 1, createdAt: preMarketCreatedAt });
    await tick(sessionCloseTs + 3 * 24 * 60 * 60 * 1000); // 3 days after close — past the 1-day grace window
    const staleOrder = getOrderRow(staleOrderId);
    assert(staleOrder.status === "expired", `order past the grace window expires instead of filling (status=${staleOrder.status})`);
    assert(staleOrder.filled_quantity === 0, "the stale order was not filled");
    assert(/wasn't caught up/i.test(staleOrder.status_reason ?? ""), `status_reason explains why it expired instead of catching up (got: "${staleOrder.status_reason}")`);

    console.log("\n  -- price unresolvable: stays pending with a reason, doesn't guess or expire --");
    const unresolvableOrderId = insertRawOrder({ symbol: "ZZZQQQ-NOT-A-REAL-SYMBOL", quantity: 1, createdAt: preMarketCreatedAt });
    await tick(sessionCloseTs + 60 * 60 * 1000); // within grace, same offset as the successful case above
    const unresolvableOrder = getOrderRow(unresolvableOrderId);
    assert(unresolvableOrder.status === "pending", `stays pending rather than guessing a price or expiring (status=${unresolvableOrder.status})`);
    assert(unresolvableOrder.filled_quantity === 0, "nothing was filled for the unresolvable order");
    assert(!!unresolvableOrder.status_reason && /retrying/i.test(unresolvableOrder.status_reason), `status_reason explains it's waiting on a price (got: "${unresolvableOrder.status_reason}")`);
  } else {
    console.log("\n== catch-up fills ==\n  SKIPPED — needs direct order insertion and an injected clock; isolated mode only.");
  }

  // -------------------------------------------------------------------
  if (ISOLATED) {
    console.log("\n== sub-dollar/sub-cent precision: average_cost must not be cent-rounded ==");
    // Direct applyBuyFill/applySellFill calls with hand-picked prices (not
    // live quotes) so every expected number is independently computable —
    // this is exactly the bug the lead found live: DOGE $0.07513 -> stored
    // $0.08 (a real cost-basis distortion, not cosmetic, since average_cost
    // itself was rounded), and SHIB $0.0000241 -> stored $0 (division by
    // zero). Fixed by switching average_cost/average_fill_price to
    // roundPrecise (1e-8) instead of roundCents (2dp) — see pricing.ts.
    const db = getDb();

    console.log("\n  -- DOGE-like sub-dollar asset: no fees, price unchanged -> exactly $0.00 unrealized --");
    {
      const price = 0.075;
      const qty = 4000;
      transaction((db) => applyBuyFill(db, "DOGETEST-USD", "DogeTest", "crypto", qty, price, 0, Date.now(), null));
      const pos = getPositionRow(db, "DOGETEST-USD");
      close(pos.average_cost, price, 1e-9, `average_cost stores the real price, not cent-rounded (expected ${price})`);
      const costBasis = Math.round(pos.quantity * pos.average_cost * 100) / 100;
      close(costBasis, 300, 0.001, `cost basis is exactly $300.00, not a rounding-distorted figure`);
      const marketValue = Math.round(pos.quantity * price * 100) / 100;
      const unrealizedPnl = Math.round((marketValue - costBasis) * 100) / 100;
      close(unrealizedPnl, 0, 0.001, `unrealized P&L is exactly $0.00 before the price has moved, not a phantom loss`);
    }

    console.log("\n  -- same asset, with a realistic fee: a small fee-sized paper loss, not a distorted one --");
    {
      const price = 0.075;
      const qty = 4000;
      const fee = 0.3; // 0.1% of $300, matching the real crypto fee model
      transaction((db) => applyBuyFill(db, "DOGETEST2-USD", "DogeTest2", "crypto", qty, price, fee, Date.now(), null));
      const pos = getPositionRow(db, "DOGETEST2-USD");
      const expectedAvgCost = (price * qty + fee) / qty;
      close(pos.average_cost, expectedAvgCost, 1e-9, `average_cost includes the fee at full precision (expected ${expectedAvgCost})`);
      const costBasis = Math.round(pos.quantity * pos.average_cost * 100) / 100;
      close(costBasis, 300.3, 0.001, `cost basis is $300.30 (the fee, not $19+ of rounding distortion)`);
      const marketValue = Math.round(pos.quantity * price * 100) / 100;
      const unrealizedPnl = Math.round((marketValue - costBasis) * 100) / 100;
      close(unrealizedPnl, -0.3, 0.001, `unrealized P&L is exactly -$0.30 (the fee), not -$19-scale distortion`);
    }

    console.log("\n  -- SHIB-like sub-cent asset: average_cost must not collapse to $0 --");
    {
      const price = 0.0000241; // the lead's exact reproduction figure
      const qty = 1_000_000;
      transaction((db) => applyBuyFill(db, "SHIBTEST-USD", "ShibTest", "crypto", qty, price, 0, Date.now(), null));
      const pos = getPositionRow(db, "SHIBTEST-USD");
      assert(pos.average_cost > 0, `average_cost is NOT rounded to a division-by-zero $0 (got ${pos.average_cost})`);
      close(pos.average_cost, price, 1e-9, `average_cost preserves sub-cent precision (expected ${price})`);
      const costBasis = Math.round(pos.quantity * pos.average_cost * 100) / 100;
      close(costBasis, 24.1, 0.001, `cost basis is exactly $24.10`);
    }

    console.log("\n  -- SHIB-like realized round trip: sell at a higher price, exact P&L --");
    {
      const buyPrice = 0.0000241;
      const sellPrice = 0.00003; // a real, modest move
      const qty = 1_000_000;
      const buyFee = 0.02;
      const sellFee = 0.03;
      transaction((db) => applyBuyFill(db, "SHIBTEST2-USD", "ShibTest2", "crypto", qty, buyPrice, buyFee, Date.now(), null));
      const posBeforeSell = getPositionRow(db, "SHIBTEST2-USD");
      const closeResult = transaction((db) =>
        applySellFill(db, "SHIBTEST2-USD", "crypto", qty, sellPrice, sellFee, Date.now(), null),
      );
      const expectedProceeds = Math.round((sellPrice * qty - sellFee) * 100) / 100;
      const expectedCostBasisSold = Math.round(posBeforeSell.average_cost * qty * 100) / 100;
      const expectedRealizedPnl = Math.round((expectedProceeds - expectedCostBasisSold) * 100) / 100;
      close(closeResult.realizedPnl, expectedRealizedPnl, 0.01, `SHIB-like realized P&L is exact to the cent (expected ${expectedRealizedPnl})`);
      assert(!getPositionRow(db, "SHIBTEST2-USD"), "SHIB-like position fully closed");
    }

    console.log("\n  -- dollar-priced assets unaffected: AAPL-style average_cost still behaves as before --");
    {
      const price = 189.42;
      const qty = 10;
      const fee = 0;
      transaction((db) => applyBuyFill(db, "AAPLTEST", "AaplTest", "stock", qty, price, fee, Date.now(), null));
      const pos = getPositionRow(db, "AAPLTEST");
      close(pos.average_cost, price, 1e-9, `a normal stock price still stores at full precision (harmless — it's already cent-exact)`);
      const costBasis = Math.round(pos.quantity * pos.average_cost * 100) / 100;
      close(costBasis, 1894.2, 0.001, "dollar-priced cost basis still computes correctly");
    }
  } else {
    console.log("\n== sub-dollar/sub-cent precision ==\n  SKIPPED — direct DB fixtures; isolated mode only.");
  }

  // -------------------------------------------------------------------
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    console.log("\nFailures:");
    for (const f of failures) console.log(`  - ${f}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Test script crashed:", err);
  process.exit(1);
});
