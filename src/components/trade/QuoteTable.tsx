"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AssetPill,
  Badge,
  Delta,
  Table,
  type Column,
} from "@/components/ui";
import { formatCompact, formatCurrency } from "@/lib/format";
import type { Quote } from "@/lib/types";
import { instrumentHref } from "./helpers";
import { WatchStar } from "./WatchStar";

export interface QuoteTableProps {
  quotes: readonly Quote[];
  /** Screen-reader description of what this particular list is. */
  caption: string;
  loading?: boolean;
  empty?: ReactNode;
  /** Adds the watchlist star column. */
  watchColumn?: boolean;
  /** Sidebar density: symbol, price and today's move only. */
  compact?: boolean;
  /** A trailing action per row, e.g. "Remove". Stops its own propagation. */
  action?: (quote: Quote) => ReactNode;
  defaultSort?: { id: string; direction: "asc" | "desc" };
}

/**
 * The one price list in the app. Movers, the watchlist and search results are
 * all the same table so a price reads identically wherever you meet it.
 */
export function QuoteTable({
  quotes,
  caption,
  loading,
  empty,
  watchColumn = false,
  compact = false,
  action,
  defaultSort,
}: QuoteTableProps) {
  const router = useRouter();

  const columns: Column<Quote>[] = [
    {
      id: "symbol",
      header: "Symbol",
      width: compact ? undefined : "w-40",
      sortValue: (q) => q.symbol,
      cell: (q) => (
        <span className="flex items-center gap-2">
          <span className="num font-medium text-text">{q.symbol}</span>
          {q.stale ? <Badge tone="warn" size="sm">Delayed</Badge> : null}
        </span>
      ),
    },
    {
      id: "price",
      header: "Price",
      numeric: true,
      sortValue: (q) => q.price,
      cell: (q) => formatCurrency(q.price),
    },
    {
      id: "change",
      header: "Today",
      numeric: true,
      sortValue: (q) => q.changePercent,
      cell: (q) => <Delta value={q.change} percent={q.changePercent} size="sm" />,
    },
  ];

  if (!compact) {
    columns.splice(1, 0, {
      id: "name",
      header: "Name",
      secondary: true,
      sortValue: (q) => q.name,
      cell: (q) => (
        <span className="flex min-w-0 items-center gap-2 text-muted">
          <span className="block max-w-72 truncate">{q.name}</span>
          <AssetPill assetClass={q.assetClass} />
        </span>
      ),
    });

    columns.push({
      id: "volume",
      header: "Volume",
      explain: "volume",
      numeric: true,
      secondary: true,
      sortValue: (q) => q.volume,
      cell: (q) => formatCompact(q.volume),
    });
  }

  if (watchColumn) {
    columns.push({
      id: "watch",
      header: "",
      width: "w-10",
      cell: (q) => <WatchStar symbol={q.symbol} />,
      cellClassName: "text-right",
    });
  }

  if (action) {
    columns.push({
      id: "action",
      header: "",
      width: "w-24",
      cell: (q) => <span className="flex justify-end">{action(q)}</span>,
    });
  }

  return (
    <Table
      columns={columns}
      rows={quotes}
      rowKey={(q) => q.symbol}
      loading={loading}
      empty={empty}
      caption={caption}
      defaultSort={defaultSort}
      onRowClick={(q) => router.push(instrumentHref(q.symbol))}
    />
  );
}
