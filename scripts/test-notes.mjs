#!/usr/bin/env node
/**
 * Direct-call proof for the `entryNote`/`exitNote` wiring added to
 * `positions.ts` (see `docs/CONTRACTS.md` section 7 — the journal exists so
 * the trader can review *why* they entered a trade, not just how it turned
 * out).
 *
 * SAFE BY DESIGN, no flags needed: calls `applyBuyFill`/`applySellFill`
 * directly — the exact functions `fills.ts` calls on every real fill —
 * against a brand-new, isolated, fully-migrated $5,000-account SQLite DB.
 * No HTTP, no live market data (prices are supplied directly so P&L is
 * exactly known), no server involved at all, so unlike a script that talks
 * to a running server this one is structurally incapable of touching a
 * real user's `data/stocker.db` or trading history. See `test-engine.mjs`
 * for the equivalent full-order-lifecycle suite (isolated by default there
 * too, with an explicit `--target=<url> --confirm-destructive` opt-in
 * required before it will touch a live server).
 *
 * IMPORTANT: still run this with `cwd` set to an empty scratch directory
 * (it will create `<cwd>/data/stocker.db`) — never from the repo root; the
 * guard below refuses that case, but don't rely on it as the only check.
 *
 * Usage:
 *   mkdir -p /path/to/scratch && cd /path/to/scratch
 *   node --import <repoRoot>/scripts/lib/alias-loader.mjs <repoRoot>/scripts/test-notes.mjs
 */
import path from "node:path";
import { getDb, transaction } from "@/lib/db";
import { applyBuyFill, applySellFill, getPositionRow } from "@/lib/engine/positions";
import { listTrades } from "@/lib/engine/trades";

if (path.resolve(process.cwd()) === path.resolve(import.meta.dirname, "..")) {
  console.error("Refusing to run from the repo root — this would touch the real data/stocker.db. cd to a scratch dir first.");
  process.exit(1);
}

let passed = 0;
let failed = 0;
const failures = [];
let t = 1_800_000_000_000; // fixed base timestamp, incremented per fill for deterministic ordering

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

function buy(symbol, qty, price, fees, note) {
  t += 60_000;
  transaction((db) => applyBuyFill(db, symbol, symbol, "crypto", qty, price, fees, t, note));
}

function sell(symbol, qty, price, fees, note) {
  t += 60_000;
  return transaction((db) => applySellFill(db, symbol, "crypto", qty, price, fees, t, note));
}

function main() {
  const db = getDb();
  console.log(`Isolated DB at ${process.cwd()}/data/stocker.db\n`);

  console.log("== buy with a note -> flows into trades.entryNote ==");
  buy("SOL-USD", 10, 20, 0.02, "Entering on strong relative volume vs BTC");
  let pos = getPositionRow(db, "SOL-USD");
  assert(!!pos && pos.quantity === 10, `SOL-USD position opened (qty=${pos?.quantity})`);
  assert(pos.entry_note === "Entering on strong relative volume vs BTC", "position carries the buy's note");

  const closeA = sell("SOL-USD", 5, 22, 0.01, "Trimming into resistance");
  const expectedPartialPnl = Math.round((22 * 5 - 0.01 - pos.average_cost * 5) * 100) / 100;
  let trades = listTrades(10);
  let solTrade = trades.find((tr) => tr.id === closeA.tradeId);
  assert(solTrade?.entryNote === "Entering on strong relative volume vs BTC", `partial-close trade carries the buy's entry note (got: "${solTrade?.entryNote}")`);
  assert(solTrade?.exitNote === "Trimming into resistance", `partial-close trade carries the sell's exit note (got: "${solTrade?.exitNote}")`);
  assert(Math.abs(solTrade.realizedPnl - expectedPartialPnl) < 0.01, `realized P&L matches hand calc (expected ${expectedPartialPnl}, got ${solTrade.realizedPnl})`);

  console.log("\n== averaging up combines notes, doesn't overwrite ==");
  buy("SOL-USD", 5, 21, 0.01, "Adding on the dip");
  pos = getPositionRow(db, "SOL-USD");
  const expectedCombined = "Entering on strong relative volume vs BTC\n---\nAdding on the dip";
  assert(pos.entry_note === expectedCombined, `averaging up appends, doesn't overwrite (got: "${pos.entry_note}")`);

  const closeB = sell("SOL-USD", pos.quantity, 23, 0.01, "Final exit");
  trades = listTrades(10);
  const combinedTrade = trades.find((tr) => tr.id === closeB.tradeId);
  assert(combinedTrade?.entryNote === expectedCombined, `final-close trade carries the combined note (got: "${combinedTrade?.entryNote}")`);
  assert(combinedTrade?.exitNote === "Final exit", "final-close trade carries its own exit note");
  assert(!getPositionRow(db, "SOL-USD"), "SOL-USD position fully closed and removed");

  console.log("\n== re-opening after a full close starts fresh (old note not carried over) ==");
  buy("SOL-USD", 8, 19, 0.02, "New thesis after the close");
  pos = getPositionRow(db, "SOL-USD");
  assert(pos.entry_note === "New thesis after the close", `re-opened position starts with only the new note (got: "${pos.entry_note}")`);
  const closeC = sell("SOL-USD", pos.quantity, 20, 0.01, null);
  trades = listTrades(10);
  const reopenedTrade = trades.find((tr) => tr.id === closeC.tradeId);
  assert(reopenedTrade?.entryNote === "New thesis after the close", "re-opened trade carries ONLY the new note, not the old combined one");
  assert(reopenedTrade?.exitNote === null, "a null exit note on the sell stays null (not the string 'null')");

  console.log("\n== note-less buy -> null, not undefined/crash ==");
  buy("ADA-USD", 100, 0.5, 0.01, null);
  pos = getPositionRow(db, "ADA-USD");
  assert(pos.entry_note === null, `note-less buy -> position.entry_note is null (got: ${JSON.stringify(pos.entry_note)})`);
  const closeD = sell("ADA-USD", pos.quantity, 0.55, 0.01, undefined);
  trades = listTrades(10);
  const adaTrade = trades.find((tr) => tr.id === closeD.tradeId);
  assert(adaTrade?.entryNote === null, `note-less round trip -> trade.entryNote is null (got: ${JSON.stringify(adaTrade?.entryNote)})`);
  assert(adaTrade?.exitNote === null, `undefined exit note stored as null (got: ${JSON.stringify(adaTrade?.exitNote)})`);

  console.log("\n== empty-string note is treated as no note, not stored verbatim ==");
  buy("DOGE-USD", 1000, 0.1, 0.01, "   ");
  pos = getPositionRow(db, "DOGE-USD");
  assert(pos.entry_note === null, `whitespace-only note collapses to null (got: ${JSON.stringify(pos.entry_note)})`);

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    console.log("\nFailures:");
    for (const f of failures) console.log(`  - ${f}`);
    process.exit(1);
  }
}

main();
