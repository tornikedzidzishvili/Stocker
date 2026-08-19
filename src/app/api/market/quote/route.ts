import { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { getQuotes } from "@/lib/market";

export const dynamic = "force-dynamic";

const MAX_SYMBOLS = 30;

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("symbols");
  if (!raw || !raw.trim()) return fail("Missing required query param: symbols", 400);

  const symbols = Array.from(new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))).slice(
    0,
    MAX_SYMBOLS,
  );
  if (symbols.length === 0) return fail("No valid symbols provided", 400);

  try {
    // getQuotes tolerates individual failures internally - a bad symbol in
    // the batch is just missing from the result, not a route-level error.
    return ok(await getQuotes(symbols));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Quote lookup failed";
    console.error("[api/market/quote]", message);
    return fail(message, 502);
  }
}
