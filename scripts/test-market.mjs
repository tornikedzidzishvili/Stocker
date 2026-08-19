#!/usr/bin/env node
/**
 * Standalone tests for src/lib/market/hours.ts and symbols.ts — the two
 * pure-function modules the trading engine relies on for order queueing,
 * expiry, and the symbol/asset-class rule. No network, no dev server, no
 * test framework: Node 24 strips TypeScript types natively, so the .ts
 * files are imported directly. `import type` lines vanish at strip time,
 * so this also never touches the "@/lib/types" path alias.
 *
 * Run: node scripts/test-market.mjs
 */

import { getMarketState, isTradingDay, nextOpen, nextClose } from "../src/lib/market/hours.ts";
import {
  parseSymbol,
  toYahooSymbol,
  toBinanceSymbol,
  fromBinanceSymbol,
} from "../src/lib/market/symbols.ts";

let pass = 0;
let fail = 0;
const failures = [];

function assertEqual(actual, expected, label) {
  if (actual === expected) {
    pass++;
  } else {
    fail++;
    failures.push(`${label}\n    expected: ${JSON.stringify(expected)}\n    actual:   ${JSON.stringify(actual)}`);
  }
}

function assertDeepEqual(actual, expected, label) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    pass++;
  } else {
    fail++;
    failures.push(`${label}\n    expected: ${e}\n    actual:   ${a}`);
  }
}

// Builds a UTC instant for an ET wall-clock time, using an offset supplied
// by the caller rather than derived from hours.ts — this keeps the fixtures
// independent of the code under test. Every fixture date below sits safely
// mid-DST-period (DST 2026: begins 2026-03-08, ends 2026-11-01), so a
// hardcoded -4/-5 is unambiguous.
const EDT = -4;
const EST = -5;
function et(year, month, day, hour, minute, offset) {
  return new Date(Date.UTC(year, month - 1, day, hour - offset, minute));
}

/* ------------------------------------------------------------------
 * getMarketState — normal weekday, Wed 2026-06-17 (EDT), no holiday
 * ---------------------------------------------------------------- */
const NORMAL_DAY = [2026, 6, 17];
const normalDayCases = [
  [3, 0, "closed", "03:00 before pre-market opens"],
  [5, 0, "pre", "05:00 pre-market"],
  [9, 29, "pre", "09:29 - one minute before the open"],
  [9, 30, "open", "09:30 - exact open minute"],
  [12, 0, "open", "12:00 midday"],
  [15, 59, "open", "15:59 - one minute before the close"],
  [16, 0, "post", "16:00 - exact close minute, after-hours begins immediately (contract's post window is 16:00-20:00, inclusive-start)"],
  [18, 0, "post", "18:00 after-hours"],
  [20, 1, "closed", "20:01 - one minute after the post window ends"],
];
for (const [h, m, expected, label] of normalDayCases) {
  const at = et(...NORMAL_DAY, h, m, EDT);
  assertEqual(getMarketState("stock", at), expected, `normal weekday stock @ ${label}`);
  assertEqual(getMarketState("crypto", at), "open", `normal weekday crypto @ ${label} is always open`);
}

/* ------------------------------------------------------------------
 * Weekend — always closed regardless of time of day
 * ---------------------------------------------------------------- */
for (const [y, m, d, label] of [
  [2026, 6, 20, "Saturday"],
  [2026, 6, 21, "Sunday"],
]) {
  const midday = et(y, m, d, 12, 0, EDT);
  assertEqual(getMarketState("stock", midday), "closed", `${label} midday stock is closed`);
  assertEqual(isTradingDay(midday), false, `${label} is not a trading day`);
  assertEqual(getMarketState("crypto", midday), "open", `${label} crypto is still open`);
}

/* ------------------------------------------------------------------
 * Full-day holidays
 * ---------------------------------------------------------------- */
assertEqual(
  getMarketState("stock", et(2026, 7, 3, 12, 0, EDT)),
  "closed",
  "July 3 2026 (Independence Day, observed - the 4th falls on a Saturday) midday is a full closure",
);
assertEqual(isTradingDay(et(2026, 7, 3, 12, 0, EDT)), false, "July 3 2026 is not a trading day");

assertEqual(
  getMarketState("stock", et(2026, 11, 26, 12, 0, EST)),
  "closed",
  "Thanksgiving 2026-11-26 midday is a full closure",
);
assertEqual(isTradingDay(et(2026, 11, 26, 12, 0, EST)), false, "Thanksgiving 2026-11-26 is not a trading day");

/* ------------------------------------------------------------------
 * Half-day holidays — the session must actually shorten to 13:00 ET,
 * not silently keep running to 16:00.
 * ---------------------------------------------------------------- */
for (const [y, m, d, label] of [
  [2026, 11, 27, "day after Thanksgiving"],
  [2026, 12, 24, "Christmas Eve"],
]) {
  assertEqual(isTradingDay(et(y, m, d, 12, 0, EST)), true, `${label} IS a trading day (half day, not a full holiday)`);
  assertEqual(getMarketState("stock", et(y, m, d, 12, 59, EST)), "open", `${label} 12:59 ET - still in the shortened regular session`);
  assertEqual(getMarketState("stock", et(y, m, d, 13, 0, EST)), "post", `${label} 13:00 ET - early close hit, after-hours begins`);
  assertEqual(
    getMarketState("stock", et(y, m, d, 15, 0, EST)),
    "post",
    `${label} 15:00 ET must be post, NOT open - a bug that ignores the half-day flag would wrongly report open here`,
  );
  assertEqual(getMarketState("stock", et(y, m, d, 16, 59, EST)), "post", `${label} 16:59 ET - still inside the 13:00+4h post window`);
  assertEqual(getMarketState("stock", et(y, m, d, 17, 1, EST)), "closed", `${label} 17:01 ET - post window (13:00-17:00) has ended`);
}

/* ------------------------------------------------------------------
 * DST regimes — 09:30 ET must resolve correctly whether ET is
 * currently EST (Jan, UTC-5) or EDT (Jul, UTC-4). This is the single
 * most likely bug given the host machine is not in America/New_York.
 * ---------------------------------------------------------------- */
assertEqual(getMarketState("stock", et(2026, 1, 21, 9, 29, EST)), "pre", "Jan 21 2026 09:29 ET (EST) is pre-market");
assertEqual(getMarketState("stock", et(2026, 1, 21, 9, 30, EST)), "open", "Jan 21 2026 09:30 ET (EST) resolves to open");
assertEqual(getMarketState("stock", et(2026, 7, 15, 9, 29, EDT)), "pre", "Jul 15 2026 09:29 ET (EDT) is pre-market");
assertEqual(getMarketState("stock", et(2026, 7, 15, 9, 30, EDT)), "open", "Jul 15 2026 09:30 ET (EDT) resolves to open");

/* ------------------------------------------------------------------
 * nextOpen / nextClose
 * ---------------------------------------------------------------- */
// Same-day: before today's open / during today's session.
assertEqual(
  nextOpen(et(2026, 6, 17, 7, 0, EDT)),
  et(2026, 6, 17, 9, 30, EDT).getTime(),
  "nextOpen before today's open returns today's 09:30 ET",
);
assertEqual(
  nextClose(et(2026, 6, 17, 12, 0, EDT)),
  et(2026, 6, 17, 16, 0, EDT).getTime(),
  "nextClose during today's session returns today's 16:00 ET",
);
assertEqual(
  nextOpen(et(2026, 6, 17, 12, 0, EDT)),
  et(2026, 6, 18, 9, 30, EDT).getTime(),
  "nextOpen during today's session (today's open already passed) returns tomorrow's open",
);

// Friday evening -> must skip the weekend to Monday.
assertEqual(
  nextOpen(et(2026, 6, 12, 21, 0, EDT)),
  et(2026, 6, 15, 9, 30, EDT).getTime(),
  "nextOpen from Friday evening skips the weekend to Monday 09:30 ET",
);
assertEqual(
  nextClose(et(2026, 6, 12, 21, 0, EDT)),
  et(2026, 6, 15, 16, 0, EDT).getTime(),
  "nextClose from Friday evening skips the weekend to Monday 16:00 ET",
);

// Eve of a holiday that itself abuts a weekend -> must skip both.
// Thu 2026-07-02 evening -> Fri 2026-07-03 is a full holiday, Jul 4-5 is
// the weekend -> next session is Monday 2026-07-06.
assertEqual(
  nextOpen(et(2026, 7, 2, 21, 0, EDT)),
  et(2026, 7, 6, 9, 30, EDT).getTime(),
  "nextOpen from the eve of the July 3 holiday skips holiday+weekend to Monday",
);
assertEqual(
  nextClose(et(2026, 7, 2, 21, 0, EDT)),
  et(2026, 7, 6, 16, 0, EDT).getTime(),
  "nextClose from the eve of the July 3 holiday skips holiday+weekend to Monday",
);

/* ------------------------------------------------------------------
 * symbols.ts — parseSymbol / toYahooSymbol / toBinanceSymbol round-trips
 * ---------------------------------------------------------------- */
assertDeepEqual(parseSymbol("AAPL"), { symbol: "AAPL", assetClass: "stock" }, "parseSymbol AAPL");
assertDeepEqual(parseSymbol("aapl"), { symbol: "AAPL", assetClass: "stock" }, "parseSymbol lowercase input normalizes to uppercase");
assertDeepEqual(
  parseSymbol("BTC-USD"),
  { symbol: "BTC-USD", assetClass: "crypto", base: "BTC" },
  "parseSymbol BTC-USD",
);
assertDeepEqual(
  parseSymbol("btc-usd"),
  { symbol: "BTC-USD", assetClass: "crypto", base: "BTC" },
  "parseSymbol lowercase crypto input normalizes",
);
// Symbols that could misfire the "-USD" suffix rule if it were implemented
// as a substring match instead of an exact suffix match.
assertDeepEqual(
  parseSymbol("BRK-B"),
  { symbol: "BRK-B", assetClass: "stock" },
  "parseSymbol BRK-B (hyphenated stock ticker) must NOT be misread as crypto",
);
assertDeepEqual(
  parseSymbol("XUSD"),
  { symbol: "XUSD", assetClass: "stock" },
  "parseSymbol XUSD (contains USD, no hyphen) must NOT be misread as crypto",
);
assertDeepEqual(
  parseSymbol("USDT"),
  { symbol: "USDT", assetClass: "stock" },
  "parseSymbol USDT must NOT be misread as crypto",
);
assertDeepEqual(
  parseSymbol("SUSHI-USD"),
  { symbol: "SUSHI-USD", assetClass: "crypto", base: "SUSHI" },
  "parseSymbol SUSHI-USD correctly reads as crypto",
);

assertEqual(toYahooSymbol("aapl"), "AAPL", "toYahooSymbol normalizes case for stocks");
assertEqual(toYahooSymbol("btc-usd"), "BTC-USD", "toYahooSymbol passes crypto through unchanged (case-normalized)");

assertEqual(toBinanceSymbol("BTC-USD"), "BTCUSDT", "toBinanceSymbol BTC-USD -> BTCUSDT");
assertEqual(toBinanceSymbol("aapl"), null, "toBinanceSymbol returns null for stocks (lowercase input too)");

assertEqual(fromBinanceSymbol("BTCUSDT"), "BTC-USD", "fromBinanceSymbol BTCUSDT -> BTC-USD");
assertEqual(fromBinanceSymbol("ETHUSDT"), "ETH-USD", "fromBinanceSymbol ETHUSDT -> ETH-USD");

for (const symbol of ["BTC-USD", "ETH-USD", "SOL-USD", "SUSHI-USD"]) {
  const pair = toBinanceSymbol(symbol);
  assertEqual(fromBinanceSymbol(pair), symbol, `round-trip ${symbol} -> toBinanceSymbol -> fromBinanceSymbol`);
}

/* ------------------------------------------------------------------ */

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) {
  console.log("\nFailures:");
  for (const f of failures) console.log(` - ${f}`);
  process.exit(1);
}
console.log("All market-hours and symbol tests passed.");
