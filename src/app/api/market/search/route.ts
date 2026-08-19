import { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { searchInstruments } from "@/lib/market";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q");
  if (!q || !q.trim()) return ok([]); // empty query is not an error - just no results

  try {
    return ok(await searchInstruments(q));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Search failed";
    console.error("[api/market/search]", message);
    return fail(message, 502);
  }
}
