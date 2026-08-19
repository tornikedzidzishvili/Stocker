import type { NextRequest } from "next/server";
import { z } from "zod";
import { ok, fail } from "@/lib/api";
import { deleteJournalEntry, listJournal, updateJournalEntry } from "@/lib/engine/journal";
import { engineErrorResponse } from "@/lib/engine/route-helpers";

const patchSchema = z.object({
  symbol: z.string().trim().min(1).max(20).nullable().optional(),
  title: z.string().trim().min(1).max(200).optional(),
  body: z.string().max(10000).optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid journal update", 400);

  try {
    updateJournalEntry(id, parsed.data);
    return ok(listJournal());
  } catch (err) {
    return engineErrorResponse(err);
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    deleteJournalEntry(id);
    return ok(listJournal());
  } catch (err) {
    return engineErrorResponse(err);
  }
}
