"use client";

import { useRouter } from "next/navigation";
import {
  Button,
  EmptyState,
  ErrorState,
  Panel,
  SidePill,
  StatusPill,
  Table,
  useToast,
  type Column,
} from "@/components/ui";
import { errorMessage, useCancelOrder, useOrders } from "@/lib/hooks";
import { formatCurrency, formatDateTime, formatQuantity } from "@/lib/format";
import type { Order } from "@/lib/types";
import { ORDER_TYPE_LABELS, instrumentHref } from "./helpers";

/** Orders that have been accepted but not filled — the ones you can still stop. */
export function OpenOrdersPanel({ className }: { className?: string }) {
  // "open" rather than "pending": it is the documented alias for "not in a
  // terminal state", so this keeps working if the engine ever grows a second
  // non-terminal status.
  const orders = useOrders({ status: "open" });
  const cancel = useCancelOrder();
  const { toast } = useToast();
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
      cell: (o) =>
        o.filledQuantity > 0
          ? `${formatQuantity(o.filledQuantity)} / ${formatQuantity(o.quantity)}`
          : formatQuantity(o.quantity),
    },
    {
      id: "trigger",
      header: "Price",
      numeric: true,
      secondary: true,
      cell: (o) => {
        const parts = [
          o.limitPrice !== null ? `limit ${formatCurrency(o.limitPrice)}` : null,
          o.stopPrice !== null ? `stop ${formatCurrency(o.stopPrice)}` : null,
        ].filter(Boolean);
        return parts.length > 0 ? parts.join(" · ") : <span className="text-faint">market</span>;
      },
    },
    { id: "status", header: "Status", cell: (o) => <StatusPill status={o.status} /> },
    {
      id: "cancel",
      header: "",
      width: "w-24",
      cell: (o) => (
        <span className="flex justify-end">
          <Button
            variant="danger"
            size="sm"
            disabled={cancel.isPending}
            onClick={(event) => {
              event.stopPropagation();
              cancel.mutate(o.id, {
                onSuccess: () =>
                  toast({
                    title: "Order cancelled",
                    description: `${o.side === "buy" ? "Buy" : "Sell"} ${formatQuantity(o.quantity)} ${o.symbol}. Any cash it was holding is free again.`,
                  }),
                onError: (error) =>
                  toast({
                    tone: "error",
                    title: "Could not cancel it",
                    description: errorMessage(error),
                  }),
              });
            }}
          >
            Cancel
          </Button>
        </span>
      ),
    },
  ];

  return (
    <Panel
      className={className}
      title="Open orders"
      description="Waiting for the market to reach your price, or for it to reopen."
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
          caption="Your open orders"
          defaultSort={{ id: "createdAt", direction: "desc" }}
          onRowClick={(o) => router.push(instrumentHref(o.symbol))}
          empty={
            <EmptyState
              size="sm"
              title="Nothing waiting"
              description="Market orders during trading hours fill immediately, so they never appear here."
            />
          }
        />
      )}
    </Panel>
  );
}
