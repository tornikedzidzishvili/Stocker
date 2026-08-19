"use client";

import { useRouter } from "next/navigation";
import { Button, Delta, ErrorState, Panel, Stat, StatGrid } from "@/components/ui";
import { errorMessage, usePositions } from "@/lib/hooks";
import { formatCurrency, formatDate, formatQuantity } from "@/lib/format";
import { tradeHref } from "./helpers";

/**
 * "Do I already own this?" — the question that changes what every other number
 * on the research page means. Renders nothing when the answer is no.
 */
export function PositionCard({ symbol, className }: { symbol: string; className?: string }) {
  const positions = usePositions();
  const router = useRouter();

  if (positions.isError) {
    return (
      <Panel title="Your position" className={className}>
        <ErrorState
          size="sm"
          message={errorMessage(positions.error)}
          onRetry={() => void positions.refetch()}
        />
      </Panel>
    );
  }

  const position = positions.data?.find((p) => p.symbol === symbol);
  if (!position) return null;

  return (
    <Panel
      className={className}
      title="Your position"
      description={`You have owned this since ${formatDate(position.openedAt)}.`}
      actions={
        <Button
          variant="secondary"
          size="sm"
          onClick={() => router.push(tradeHref(symbol, "sell"))}
        >
          Sell this
        </Button>
      }
    >
      <StatGrid columns={4}>
        <Stat size="sm" label="Quantity" value={formatQuantity(position.quantity)} />
        <Stat
          size="sm"
          label="Average cost"
          explain="cost-basis"
          value={formatCurrency(position.averageCost)}
        />
        <Stat size="sm" label="Market value" value={formatCurrency(position.marketValue)} />
        <Stat
          size="sm"
          label="Unrealised P&L"
          explain="unrealized-pnl"
          value={formatCurrency(position.unrealizedPnl)}
          delta={
            <Delta
              value={position.unrealizedPnl}
              percent={position.unrealizedPnlPercent}
              size="sm"
            />
          }
        />
      </StatGrid>
    </Panel>
  );
}
