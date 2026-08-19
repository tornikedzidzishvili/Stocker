"use client";

import { useRouter } from "next/navigation";
import {
  EmptyState,
  ErrorState,
  Panel,
  SidePill,
  StatusPill,
  Table,
  Tooltip,
  type Column,
} from "@/components/ui";
import { errorMessage, useOrders } from "@/lib/hooks";
import { formatCurrency, formatDateTime, formatQuantity } from "@/lib/format";
import type { Order } from "@/lib/types";
import { ORDER_TYPE_LABELS, instrumentHref } from "./helpers";

const HISTORY_LIMIT = 25;

/** Everything you have sent the engine lately, whatever became of it. */
export function OrderHistoryPanel({ className }: { className?: string }) {
  const orders = useOrders({ limit: HISTORY_LIMIT });
  const router = useRouter();

  const columns: Column<Order>[] = [
    {
      id: "createdAt",
      header: "Placed",
      sortValue: (o) => o.createdAt,
      cell: (o) => <span className="num text-muted">{formatDateTime(o.createdAt)}</span>,
    },
    {
      id: "symbol",
      header: "Symbol",
      sortValue: (o) => o.symbol,
      cell: (o) => <span className="num font-medium text-text">{o.symbol}</span>,
    },
    { id: "side", header: "Side", cell: (o) => <SidePill side={o.side} /> },
    {
      id: "type",
      header: "Type",
      secondary: true,
      cell: (o) => <span className="text-muted">{ORDER_TYPE_LABELS[o.type]}</span>,
    },
    {
      id: "quantity",
      header: "Quantity",
      numeric: true,
      sortValue: (o) => o.quantity,
      cell: (o) => formatQuantity(o.quantity),
    },
    {
      id: "fill",
      header: "Fill price",
      explain: "fill-price",
      numeric: true,
      sortValue: (o) => o.averageFillPrice ?? 0,
      cell: (o) =>
        o.averageFillPrice === null ? (
          <span className="text-faint">--</span>
        ) : (
          formatCurrency(o.averageFillPrice, true)
        ),
    },
    {
      id: "fees",
      header: "Fees",
      numeric: true,
      secondary: true,
      sortValue: (o) => o.fees,
      cell: (o) => formatCurrency(o.fees, true),
    },
    {
      id: "status",
      header: "Status",
      cell: (o) =>
        o.statusReason ? (
          <Tooltip content={o.statusReason}>
            <span className="inline-flex">
              <StatusPill status={o.status} />
            </span>
          </Tooltip>
        ) : (
          <StatusPill status={o.status} />
        ),
    },
    {
      id: "note",
      header: "Why",
      secondary: true,
      cell: (o) =>
        o.note ? (
          <span className="block max-w-64 truncate text-muted" title={o.note}>
            {o.note}
          </span>
        ) : (
          <span className="text-faint">--</span>
        ),
    },
  ];

  return (
    <Panel
      className={className}
      title="Recent orders"
      description="Your last 25 orders, filled or not. The reasons you wrote are kept with them."
      bodyFlush
    >
      {orders.isError ? (
        <div className="p-4">
          <ErrorState message={errorMessage(orders.error)} onRetry={() => void orders.refetch()} />
        </div>
      ) : (
        <Table
          columns={columns}
          rows={orders.data ?? []}
          rowKey={(o) => o.id}
          loading={orders.isPending}
          caption="Your recent orders"
          onRowClick={(o) => router.push(instrumentHref(o.symbol))}
          empty={
            <EmptyState
              size="sm"
              title="No orders yet"
              description="Place your first paper trade with the ticket above."
            />
          }
        />
      )}
    </Panel>
  );
}
