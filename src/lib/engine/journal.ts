import { getDb, newId } from "@/lib/db";
import type { JournalEntry } from "@/lib/types";
import { ValidationError } from "./errors";

interface JournalRow {
  id: string;
  symbol: string | null;
  order_id: string | null;
  title: string;
  body: string;
  tags: string;
  created_at: number;
  updated_at: number;
}

function toEntry(row: JournalRow): JournalEntry {
  let tags: string[] = [];
  try {
    tags = JSON.parse(row.tags);
  } catch {
    tags = [];
  }
  return {
    id: row.id,
    symbol: row.symbol,
    orderId: row.order_id,
    title: row.title,
    body: row.body,
    tags,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listJournal(): JournalEntry[] {
  const rows = getDb().prepare("SELECT * FROM journal ORDER BY created_at DESC").all() as unknown as JournalRow[];
  return rows.map(toEntry);
}

export interface CreateJournalInput {
  symbol?: string | null;
  title: string;
  body?: string;
  tags?: string[];
}

export function createJournalEntry(input: CreateJournalInput): JournalEntry {
  const db = getDb();
  const now = Date.now();
  const id = newId("jrn");
  db.prepare(
    `INSERT INTO journal (id, symbol, order_id, title, body, tags, created_at, updated_at)
     VALUES (?, ?, NULL, ?, ?, ?, ?, ?)`,
  ).run(id, input.symbol ?? null, input.title, input.body ?? "", JSON.stringify(input.tags ?? []), now, now);
  return toEntry(db.prepare("SELECT * FROM journal WHERE id = ?").get(id) as unknown as JournalRow);
}

export interface UpdateJournalInput {
  symbol?: string | null;
  title?: string;
  body?: string;
  tags?: string[];
}

export function updateJournalEntry(id: string, patch: UpdateJournalInput): JournalEntry {
  const db = getDb();
  const existing = db.prepare("SELECT * FROM journal WHERE id = ?").get(id) as unknown as JournalRow | undefined;
  if (!existing) throw new ValidationError(`Journal entry ${id} not found`);
  const now = Date.now();
  db.prepare("UPDATE journal SET symbol = ?, title = ?, body = ?, tags = ?, updated_at = ? WHERE id = ?").run(
    patch.symbol !== undefined ? patch.symbol : existing.symbol,
    patch.title ?? existing.title,
    patch.body ?? existing.body,
    patch.tags ? JSON.stringify(patch.tags) : existing.tags,
    now,
    id,
  );
  return toEntry(db.prepare("SELECT * FROM journal WHERE id = ?").get(id) as unknown as JournalRow);
}

export function deleteJournalEntry(id: string): void {
  const result = getDb().prepare("DELETE FROM journal WHERE id = ?").run(id);
  if (result.changes === 0) throw new ValidationError(`Journal entry ${id} not found`);
}
