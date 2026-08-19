import type { NextRequest } from "next/server";
import { z } from "zod";
import { ok, fail, handle } from "@/lib/api";
import { addToWatchlist, listWatchlist } from "@/lib/engine/watchlist";
import { engineErrorResponse } from "@/lib/engine/route-helpers";

const addSchema = z.object({ symbol: z.string().trim().min(1).max(20), note: z.string().max(500).optional() });

export async function GET() {
  return handle(async () => listWatchlist());
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = addSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid watchlist entry", 400);

  try {
    await addToWatchlist(parsed.data.symbol, parsed.data.note);
    // Per CONTRACTS.md the whole watchlist route group returns the list,
    // so the UI can swap it in without a second round trip.
    return ok(listWatchlist());
  } catch (err) {
    return engineErrorResponse(err);
  }
}
