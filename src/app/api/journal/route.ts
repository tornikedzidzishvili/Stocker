import type { NextRequest } from "next/server";
import { z } from "zod";
import { ok, fail, handle } from "@/lib/api";
import { createJournalEntry, listJournal } from "@/lib/engine/journal";
import { engineErrorResponse } from "@/lib/engine/route-helpers";

const createSchema = z.object({
  symbol: z.string().trim().min(1).max(20).nullable().optional(),
  title: z.string().trim().min(1).max(200),
  body: z.string().max(10000).optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
});

export async function GET() {
  return handle(async () => listJournal());
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid journal entry", 400);

  try {
    createJournalEntry(parsed.data);
    // Whole journal route group returns the list — see watchlist for the same convention.
    return ok(listJournal());
  } catch (err) {
    return engineErrorResponse(err);
  }
}
