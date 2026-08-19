import { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { getCandles } from "@/lib/market";
import type { CandleInterval, CandleRange } from "@/lib/types";

export const dynamic = "force-dynamic";

const VALID_RANGES = new Set<CandleRange>(["1D", "5D", "1M", "3M", "6M", "1Y", "5Y"]);
const VALID_INTERVALS = new Set<CandleInterval>(["1m", "5m", "15m", "1h", "1d", "1wk"]);

export async function GET(req: NextRequest) {
  const symbol = req.nextUrl.searchParams.get("symbol");
  const range = req.nextUrl.searchParams.get("range");
  const interval = req.nextUrl.searchParams.get("interval");

  if (!symbol) return fail("Missing required query param: symbol", 400);
  if (!range || !VALID_RANGES.has(range as CandleRange)) {
    return fail(`Invalid range. Expected one of: ${[...VALID_RANGES].join(", ")}`, 400);
  }
  if (interval && !VALID_INTERVALS.has(interval as CandleInterval)) {
    return fail(`Invalid interval. Expected one of: ${[...VALID_INTERVALS].join(", ")}`, 400);
  }

  try {
    const candles = await getCandles(symbol, range as CandleRange, (interval as CandleInterval) || undefined);
    return ok(candles);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Candle lookup failed";
    console.error("[api/market/candles]", message);
    return fail(message, 404);
  }
}
