"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Page } from "@/components/shell";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Skeleton,
  useToast,
} from "@/components/ui";
import {
  errorMessage,
  useDeleteJournalEntry,
  useJournal,
  useOrders,
  usePositions,
  useTrades,
} from "@/lib/hooks";
import { cn, formatDuration } from "@/lib/format";
import type { JournalEntry, Order, Position, Trade } from "@/lib/types";
import { EntryCard, type EntryOutcome } from "./EntryCard";
import { EntryDialog } from "./EntryDialog";

const ALL = "__all__";

/**
 * An entry written on a sell ticket is timestamped at the same instant as the
 * close it describes, so "the next close after this note" can miss it by
 * milliseconds. Allow a small window backwards for those.
 */
const EXIT_NOTE_WINDOW_MS = 5 * 60_000;

/**
 * How the trade an entry is about actually went — the other half of the
 * learning loop. An open position reports its unrealized move; otherwise the
 * outcome is the close this note was predicting.
 */
function outcomeFor(
  entry: JournalEntry,
  positions: readonly Position[],
  trades: readonly Trade[],
): EntryOutcome | undefined {
  if (!entry.symbol) return undefined;

  const open = positions.find((position) => position.symbol === entry.symbol);
  if (open) {
    return {
      open: true,
      label: "still open",
      pnl: open.unrealizedPnl,
      pnlPercent: open.unrealizedPnlPercent,
    };
  }

  const mine = trades.filter((trade) => trade.symbol === entry.symbol);
  const closed =
    mine.filter((trade) => trade.exitAt >= entry.createdAt).sort((a, b) => a.exitAt - b.exitAt)[0] ??
    // An exit rationale describes the close that had just happened.
    (entry.orderId
      ? mine
          .filter((trade) => entry.createdAt - trade.exitAt <= EXIT_NOTE_WINDOW_MS)
          .sort((a, b) => b.exitAt - a.exitAt)[0]
      : undefined);
  if (!closed) return undefined;

  return {
    open: false,
    label: `closed after ${formatDuration(closed.holdingPeriodHours)}`,
    pnl: closed.realizedPnl,
    pnlPercent: closed.realizedPnlPercent,
  };
}

export default function JournalPage() {
  const router = useRouter();
  const journal = useJournal();
  const positions = usePositions();
  const trades = useTrades(200);
  const orders = useOrders({ limit: 200 });
  const remove = useDeleteJournalEntry();
  const { toast } = useToast();

  const [query, setQuery] = useState("");
  const [symbol, setSymbol] = useState<string>(ALL);
  const [tag, setTag] = useState<string | null>(null);
  const [editing, setEditing] = useState<JournalEntry | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState<JournalEntry | null>(null);

  const entries = useMemo(() => journal.data ?? [], [journal.data]);

  const orderById = useMemo(() => {
    const map = new Map<string, Order>();
    for (const order of orders.data ?? []) map.set(order.id, order);
    return map;
  }, [orders.data]);

  const symbols = useMemo(
    () =>
      Array.from(new Set(entries.map((entry) => entry.symbol).filter((s): s is string => Boolean(s)))).sort(),
    [entries],
  );

  const tags = useMemo(
    () => Array.from(new Set(entries.flatMap((entry) => entry.tags))).sort(),
    [entries],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (symbol !== ALL && entry.symbol !== symbol) return false;
      if (tag && !entry.tags.includes(tag)) return false;
      if (!needle) return true;
      return (
        entry.title.toLowerCase().includes(needle) ||
        entry.body.toLowerCase().includes(needle) ||
        (entry.symbol?.toLowerCase().includes(needle) ?? false)
      );
    });
  }, [entries, query, symbol, tag]);

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (entry: JournalEntry) => {
    setEditing(entry);
    setDialogOpen(true);
  };

  const confirmDelete = () => {
    if (!deleting) return;
    remove.mutate(deleting.id, {
      onSuccess: () => {
        toast({ tone: "success", title: "Entry deleted" });
        setDeleting(null);
      },
      onError: (error) =>
        toast({
          tone: "error",
          title: "Could not delete the entry",
          description: errorMessage(error),
        }),
    });
  };

  const filtersActive = query.trim() !== "" || symbol !== ALL || tag !== null;

  return (
    <Page
      title="Journal"
      description="What you thought before the trade, next to what the trade actually did. This is where learning to invest actually happens."
      actions={
        <Button size="sm" onClick={openNew}>
          New entry
        </Button>
      }
      toolbar={
        entries.length > 0 ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <Input
                className="w-full sm:w-72"
                size="sm"
                label="Search"
                placeholder="Title, note or symbol"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <Select
                className="w-full sm:w-48"
                size="sm"
                label="Symbol"
                value={symbol}
                onChange={(event) => setSymbol(event.target.value)}
                options={[
                  { value: ALL, label: "All symbols" },
                  ...symbols.map((value) => ({ value, label: value })),
                ]}
              />
              {filtersActive ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setQuery("");
                    setSymbol(ALL);
                    setTag(null);
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>
            {tags.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="label mr-1">Tags</span>
                {tags.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={tag === value}
                    onClick={() => setTag(tag === value ? null : value)}
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-xs transition-colors",
                      tag === value
                        ? "border-accent/35 bg-accent-quiet text-accent"
                        : "border-border text-muted hover:border-border-strong hover:text-text",
                    )}
                  >
                    #{value}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : undefined
      }
    >
      {journal.isError ? (
        <ErrorState message={errorMessage(journal.error)} onRetry={() => void journal.refetch()} />
      ) : journal.isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-40 w-full" label="Loading your journal" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          title="Your journal is empty"
          description="Write down why you are making a trade before you make it. Later, Stocker shows you the result right beside the reasoning — which is how you find out whether you were right for the reason you thought."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="sm" onClick={openNew}>
                Write your first entry
              </Button>
              <Button size="sm" variant="secondary" onClick={() => router.push("/trade")}>
                Place an order with a note
              </Button>
            </div>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          size="sm"
          title="Nothing matches those filters"
          description="Try a different symbol or tag, or clear the filters to see everything."
          action={{
            label: "Clear filters",
            onClick: () => {
              setQuery("");
              setSymbol(ALL);
              setTag(null);
            },
          }}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((entry) => (
            <EntryCard
              key={entry.id}
              entry={entry}
              order={entry.orderId ? orderById.get(entry.orderId) : undefined}
              outcome={outcomeFor(entry, positions.data ?? [], trades.data ?? [])}
              onEdit={openEdit}
              onDelete={setDeleting}
              onSelectTag={setTag}
            />
          ))}
        </div>
      )}

      <EntryDialog open={dialogOpen} onClose={() => setDialogOpen(false)} entry={editing} />

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        destructive
        loading={remove.isPending}
        title="Delete this entry?"
        confirmLabel="Delete entry"
        description={
          deleting
            ? `"${deleting.title}" will be removed. Notes you wrote when you were wrong are usually the most useful ones to keep.`
            : ""
        }
        onConfirm={confirmDelete}
      />
    </Page>
  );
}
