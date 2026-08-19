"use client";

import { useMemo } from "react";
import { EmptyState, ErrorState, IconButton, Panel, useToast } from "@/components/ui";
import { X } from "lucide-react";
import {
  errorMessage,
  useQuotes,
  useRemoveFromWatchlist,
  useWatchlist,
} from "@/lib/hooks";
import type { Quote } from "@/lib/types";
import { QuoteTable } from "./QuoteTable";

const EMPTY: Quote[] = [];

/**
 * The watchlist with live prices. Rows only appear once a real quote exists —
 * a watched symbol with no price shows as a count, never as a made-up number.
 */
export function WatchlistPanel() {
  const watchlist = useWatchlist();
  const remove = useRemoveFromWatchlist();
  const { toast } = useToast();

  const symbols = useMemo(
    () => (watchlist.data ?? []).map((item) => item.symbol),
    [watchlist.data],
  );
  const quotes = useQuotes(symbols);

  // Keep the trader's own ordering rather than the quote endpoint's.
  const rows = useMemo(() => {
    const bySymbol = new Map((quotes.data ?? []).map((q) => [q.symbol, q]));
    return symbols.map((s) => bySymbol.get(s)).filter((q): q is Quote => Boolean(q));
  }, [quotes.data, symbols]);

  const missing = symbols.length - rows.length;
  const loading = watchlist.isPending || (symbols.length > 0 && quotes.isPending);

  return (
    <Panel
      title="Watchlist"
      description="Things you are following. Star anything on this page to add it."
      bodyFlush
    >
      {watchlist.isError ? (
        <div className="p-4">
          <ErrorState
            message={errorMessage(watchlist.error)}
            onRetry={() => void watchlist.refetch()}
          />
        </div>
      ) : (
        <>
          <QuoteTable
            quotes={loading ? EMPTY : rows}
            loading={loading}
            caption="Your watchlist"
            compact
            action={(quote) => (
              <IconButton
                variant="ghost"
                size="sm"
                label={`Remove ${quote.symbol} from watchlist`}
                icon={<X className="size-3.5" aria-hidden />}
                disabled={remove.isPending}
                onClick={(event) => {
                  event.stopPropagation();
                  remove.mutate(quote.symbol, {
                    onSuccess: () =>
                      toast({ title: "Removed from watchlist", description: quote.symbol }),
                    onError: (error) =>
                      toast({
                        tone: "error",
                        title: "Could not remove it",
                        description: errorMessage(error),
                      }),
                  });
                }}
              />
            )}
            empty={
              <EmptyState
                size="sm"
                title="Nothing on your watchlist"
                description="Search for a symbol above, or star a mover, to start following it."
              />
            }
          />
          {!loading && missing > 0 ? (
            <p className="border-t border-border px-4 py-2 text-xs text-muted">
              {missing} watched {missing === 1 ? "symbol has" : "symbols have"} no live price right
              now.
            </p>
          ) : null}
        </>
      )}
    </Panel>
  );
}
