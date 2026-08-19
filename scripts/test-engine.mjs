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
import { getLivePositions } from "@/lib/engine/positions";
import { listTrades } from "@/lib/engine/trades";
import { createJournalEntry, listJournal } from "@/lib/engine/journal";
import { getQuotes } from "@/lib/market";
import { getDb } from "@/lib/db";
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
