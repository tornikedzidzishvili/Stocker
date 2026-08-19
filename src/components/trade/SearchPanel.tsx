"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import {
  AssetPill,
  Delta,
  EmptyState,
  ErrorState,
  Input,
  Panel,
  Table,
  type Column,
} from "@/components/ui";
import { errorMessage, useQuotes, useSearch } from "@/lib/hooks";
import { formatCurrency } from "@/lib/format";
import type { Instrument } from "@/lib/types";
import { instrumentHref } from "./helpers";
import { WatchStar } from "./WatchStar";

const EMPTY_SYMBOLS: string[] = [];

/**
 * Search that answers the next question too: results carry a live price, so
 * "is this the AAPL I meant?" is settled without another click.
 */
export function SearchPanel() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const results = useSearch(query);

  const instruments = useMemo(() => results.data ?? [], [results.data]);
  const symbols = useMemo(
    () => (instruments.length > 0 ? instruments.map((i) => i.symbol) : EMPTY_SYMBOLS),
    [instruments],
  );
  const quotes = useQuotes(symbols);
  const quoteBySymbol = useMemo(
    () => new Map((quotes.data ?? []).map((q) => [q.symbol, q])),
    [quotes.data],
  );

  const columns: Column<Instrument>[] = [
    {
      id: "symbol",
      header: "Symbol",
      width: "w-32",
      cell: (i) => <span className="num font-medium text-text">{i.symbol}</span>,
    },
    {
      id: "name",
      header: "Name",
      cell: (i) => (
        <span className="flex items-center gap-2 text-muted">
          <span className="truncate">{i.name}</span>
          <AssetPill assetClass={i.assetClass} />
        </span>
      ),
    },
    {
      id: "exchange",
      header: "Exchange",
      secondary: true,
      cell: (i) => <span className="text-muted">{i.exchange || "--"}</span>,
    },
    {
      id: "price",
      header: "Price",
      numeric: true,
      cell: (i) => {
        const quote = quoteBySymbol.get(i.symbol);
        return quote ? formatCurrency(quote.price) : <span className="text-faint">--</span>;
      },
    },
    {
      id: "change",
      header: "Today",
      numeric: true,
      cell: (i) => {
        const quote = quoteBySymbol.get(i.symbol);
        return quote ? (
          <Delta value={quote.change} percent={quote.changePercent} size="sm" />
        ) : (
          <span className="text-faint">--</span>
        );
      },
    },
    {
      id: "watch",
      header: "",
      width: "w-10",
      cellClassName: "text-right",
      cell: (i) => <WatchStar symbol={i.symbol} />,
    },
  ];

  const searching = query.trim().length >= 2;

  return (
    <Panel
      title="Find something to trade"
      description="Search stocks, ETFs and crypto by name or symbol. Crypto symbols end in -USD."
      bodyFlush
    >
      <div className="px-4 pb-3">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Try AAPL, Tesla, or bitcoin"
          aria-label="Search instruments"
          prefix={<Search className="size-3.5" aria-hidden />}
          hint="Two characters or more. Press Ctrl-K anywhere for the quick palette."
        />
      </div>
      {!searching ? null : results.isError ? (
        <div className="p-4">
          <ErrorState message={errorMessage(results.error)} onRetry={() => void results.refetch()} />
        </div>
      ) : (
        <Table
          columns={columns}
          rows={instruments}
          rowKey={(i) => i.symbol}
          loading={results.isPending}
          caption={`Search results for ${query}`}
          onRowClick={(i) => router.push(instrumentHref(i.symbol))}
          empty={
            <EmptyState
              size="sm"
              title="No matches"
              description="Check the spelling, or try the company name instead of the symbol."
            />
          }
        />
      )}
    </Panel>
  );
}
