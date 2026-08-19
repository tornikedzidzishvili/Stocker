"use client";

import { Pencil, Trash2 } from "lucide-react";
import { Badge, Delta, IconButton, StatusPill } from "@/components/ui";
import { formatDateTime, formatQuantity } from "@/lib/format";
import type { JournalEntry, Order } from "@/lib/types";

export interface EntryOutcome {
  /** Whether the position this entry is about is still open. */
  open: boolean;
  /** Plain-language framing, e.g. "Closed after 2d 4h". */
  label: string;
  pnl: number;
  pnlPercent: number;
}

export interface EntryCardProps {
  entry: JournalEntry;
  /** The order this entry was written against, when it was auto-created. */
  order?: Order;
  /** How the trade actually went — the other half of the learning loop. */
  outcome?: EntryOutcome;
  onEdit: (entry: JournalEntry) => void;
  onDelete: (entry: JournalEntry) => void;
  onSelectTag: (tag: string) => void;
}

/**
 * One rationale, with what actually happened set right next to it. Reading the
 * prediction and the result together is the whole reason the journal exists.
 */
export function EntryCard({
  entry,
  order,
  outcome,
  onEdit,
  onDelete,
  onSelectTag,
}: EntryCardProps) {
  return (
    <article className="rounded-lg border border-border bg-surface seam">
      <div className="flex items-start justify-between gap-4 px-4 py-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold leading-snug text-text">{entry.title}</h3>
          <p className="mt-0.5 text-xs text-muted">
            <span className="num">{formatDateTime(entry.createdAt)}</span>
            {entry.updatedAt > entry.createdAt ? " · edited" : ""}
            {order ? " · written on the order ticket" : ""}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <IconButton
            variant="ghost"
            size="sm"
            label={`Edit "${entry.title}"`}
            icon={<Pencil aria-hidden className="size-3.5" />}
            onClick={() => onEdit(entry)}
          />
          <IconButton
            variant="ghost"
            size="sm"
            label={`Delete "${entry.title}"`}
            icon={<Trash2 aria-hidden className="size-3.5" />}
            onClick={() => onDelete(entry)}
          />
        </div>
      </div>

      {entry.symbol || entry.tags.length > 0 || order ? (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border px-4 py-2">
          {entry.symbol ? (
            <Badge tone="accent" className="num">
              {entry.symbol}
            </Badge>
          ) : null}
          {order ? (
            <>
              <Badge tone="muted" size="sm" className="num capitalize">
                {order.side} {formatQuantity(order.quantity)} · {order.type.replace("_", " ")}
              </Badge>
              <StatusPill status={order.status} size="sm" />
            </>
          ) : null}
          {entry.tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onSelectTag(tag)}
              className="rounded-full border border-border px-2 py-0.5 text-2xs text-muted transition-colors hover:border-border-strong hover:text-text"
            >
              #{tag}
            </button>
          ))}
        </div>
      ) : null}

      {entry.body ? (
        <p className="whitespace-pre-wrap border-t border-border px-4 py-3 text-sm leading-relaxed text-muted">
          {entry.body}
        </p>
      ) : null}

      {outcome ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-sunken px-4 py-2.5">
          <span className="label">What happened · {outcome.label}</span>
          <Delta value={outcome.pnl} percent={outcome.pnlPercent} size="sm" />
        </div>
      ) : null}
    </article>
  );
}
