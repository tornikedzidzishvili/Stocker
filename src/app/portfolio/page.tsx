"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Page, Section } from "@/components/shell";
import {
  AssetPill,
  Delta,
  EmptyState,
  ErrorState,
  Panel,
  StatGrid,
  StatTile,
  Table,
  buildSeriesScale,
  type Column,
} from "@/components/ui";
import { AllocationBreakdown } from "@/components/analytics/AllocationBreakdown";
import { SettingsPanel } from "@/components/portfolio/SettingsPanel";
import {
  errorMessage,
  useAnalytics,
  usePortfolio,
  usePositions,
  useSettings,
  useTrades,
} from "@/lib/hooks";
import {
  formatCurrency,
  formatDate,
  formatDuration,
  formatPercent,
  formatQuantity,
  formatSignedCurrency,
  pnlColor,
} from "@/lib/format";
import type { Position, Trade } from "@/lib/types";

export default function PortfolioPage() {
  const router = useRouter();
  const portfolio = usePortfolio();
  const positions = usePositions();
  const trades = useTrades(100);
  const settings = useSettings();
  const analytics = useAnalytics(settings.data?.benchmarkSymbol ?? "SPY");

  const summary = portfolio.data;
  const bySymbol = analytics.data?.allocationBySymbol ?? [];
  const byAssetClass = analytics.data?.allocationByAssetClass ?? [];
  const symbolScale = useMemo(
    () => buildSeriesScale(bySymbol.map((slice) => slice.label)),
    [bySymbol],
  );

  const positionColumns: Column<Position>[] = [
    {
      id: "symbol",
      header: "Symbol",
      cell: (position) => (
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="num font-medium text-text">{position.symbol}</span>
            <AssetPill assetClass={position.assetClass} />
          </div>
          <p className="truncate text-xs text-muted">{position.name}</p>
        </div>
      ),
      sortValue: (position) => position.symbol,
    },
    {
      id: "quantity",
      header: "Qty",
      numeric: true,
      width: "w-24",
      cell: (position) => formatQuantity(position.quantity),
      sortValue: (position) => position.quantity,
    },
    {
      id: "averageCost",
      header: "Avg cost",
      explain: "cost-basis",
      numeric: true,
      secondary: true,
      cell: (position) => formatCurrency(position.averageCost, true),
      sortValue: (position) => position.averageCost,
    },
    {
      id: "price",
      header: "Price",
      numeric: true,
      cell: (position) => formatCurrency(position.currentPrice, true),
      sortValue: (position) => position.currentPrice,
    },
    {
      id: "marketValue",
      header: "Market value",
      numeric: true,
      cell: (position) => formatCurrency(position.marketValue),
      sortValue: (position) => position.marketValue,
    },
    {
      id: "unrealized",
      header: "Unrealized",
      explain: "unrealized-pnl",
      numeric: true,
      cell: (position) => (
        <Delta
          value={position.unrealizedPnl}
          percent={position.unrealizedPnlPercent}
          size="sm"
          className="justify-end"
        />
      ),
      sortValue: (position) => position.unrealizedPnl,
    },
    {
      id: "day",
      header: "Today",
      explain: "day-pnl",
      numeric: true,
      secondary: true,
      cell: (position) => (
        <Delta
          value={position.dayPnl}
          percent={position.dayPnlPercent}
          size="sm"
          className="justify-end"
        />
      ),
      sortValue: (position) => position.dayPnl,
    },
    {
      id: "allocation",
      header: "Weight",
      explain: "allocation",
      numeric: true,
      width: "w-24",
      cell: (position) => `${position.allocationPercent.toFixed(1)}%`,
      sortValue: (position) => position.allocationPercent,
    },
  ];

  const tradeColumns: Column<Trade>[] = [
    {
      id: "symbol",
      header: "Symbol",
      cell: (trade) => (
        <div className="flex items-center gap-2">
          <span className="num font-medium text-text">{trade.symbol}</span>
          <AssetPill assetClass={trade.assetClass} />
        </div>
      ),
      sortValue: (trade) => trade.symbol,
    },
    {
      // The rationale you wrote on each ticket, sitting next to what the trade
      // actually earned. Both are null for a trade placed without a note.
      id: "why",
      header: "Why",
      width: "w-64",
      secondary: true,
      cell: (trade) =>
        trade.entryNote || trade.exitNote ? (
          <div className="min-w-0 space-y-0.5">
            {trade.entryNote ? (
              <p className="truncate text-xs text-muted" title={trade.entryNote}>
                <span className="text-faint">In </span>
                {trade.entryNote}
              </p>
            ) : null}
            {trade.exitNote ? (
              <p className="truncate text-xs text-muted" title={trade.exitNote}>
                <span className="text-faint">Out </span>
                {trade.exitNote}
              </p>
            ) : null}
          </div>
        ) : (
          <span className="text-xs text-faint">No note</span>
        ),
    },
    {
      id: "quantity",
      header: "Qty",
      numeric: true,
      width: "w-24",
      cell: (trade) => formatQuantity(trade.quantity),
      sortValue: (trade) => trade.quantity,
    },
    {
      id: "entry",
      header: "Entry",
      explain: "fill-price",
      numeric: true,
      secondary: true,
      cell: (trade) => formatCurrency(trade.entryPrice, true),
      sortValue: (trade) => trade.entryPrice,
    },
    {
      id: "exit",
      header: "Exit",
      numeric: true,
      secondary: true,
      cell: (trade) => formatCurrency(trade.exitPrice, true),
      sortValue: (trade) => trade.exitPrice,
    },
    {
      id: "realized",
      header: "Realized P&L",
      explain: "realized-pnl",
      numeric: true,
      cell: (trade) => (
        <Delta
          value={trade.realizedPnl}
          percent={trade.realizedPnlPercent}
          size="sm"
          className="justify-end"
        />
      ),
      sortValue: (trade) => trade.realizedPnl,
    },
    {
      id: "fees",
      header: "Fees",
      numeric: true,
      secondary: true,
      cell: (trade) => formatCurrency(trade.fees),
      sortValue: (trade) => trade.fees,
    },
    {
      id: "held",
      header: "Held",
      explain: "holding-period",
      numeric: true,
      width: "w-24",
      cell: (trade) => formatDuration(trade.holdingPeriodHours),
      sortValue: (trade) => trade.holdingPeriodHours,
    },
    {
      id: "closed",
      header: "Closed",
      numeric: true,
      cell: (trade) => <span className="text-xs text-muted">{formatDate(trade.exitAt)}</span>,
      sortValue: (trade) => trade.exitAt,
    },
  ];

  return (
    <Page
      title="Portfolio"
      description="What you own, what it cost, and what it has done since."
    >
      {portfolio.isError ? (
        <ErrorState
          message={errorMessage(portfolio.error)}
          onRetry={() => void portfolio.refetch()}
        />
      ) : (
        <StatGrid columns={4}>
          <StatTile
            label="Market value"
            explain="allocation"
            loading={portfolio.isPending}
            value={summary ? formatCurrency(summary.positionsValue) : "--"}
            delta={
              summary ? (
                <span className="text-xs text-muted">
                  {summary.positionCount} position{summary.positionCount === 1 ? "" : "s"} ·{" "}
                  {summary.investedPercent.toFixed(1)}% of equity
                </span>
              ) : undefined
            }
          />
          <StatTile
            label="Unrealized P&L"
            explain="unrealized-pnl"
            loading={portfolio.isPending}
            value={
              summary ? (
                <span className={pnlColor(summary.unrealizedPnl)}>
                  {formatSignedCurrency(summary.unrealizedPnl)}
                </span>
              ) : (
                "--"
              )
            }
            delta={
              summary ? (
                <span className="text-xs text-muted">On positions you still hold.</span>
              ) : undefined
            }
          />
          <StatTile
            label="Realized P&L"
            explain="realized-pnl"
            loading={portfolio.isPending}
            value={
              summary ? (
                <span className={pnlColor(summary.realizedPnl)}>
                  {formatSignedCurrency(summary.realizedPnl)}
                </span>
              ) : (
                "--"
              )
            }
            delta={
              summary ? (
                <span className="text-xs text-muted">Locked in by closing trades.</span>
              ) : undefined
            }
          />
          <StatTile
            label="Cash"
            explain="buying-power"
            loading={portfolio.isPending}
            value={summary ? formatCurrency(summary.cash) : "--"}
            delta={
              summary ? (
                <span className="text-xs text-muted">
                  {summary.reservedCash > 0
                    ? `${formatCurrency(summary.reservedCash)} reserved`
                    : `${formatCurrency(summary.totalFees)} paid in fees so far`}
                </span>
              ) : undefined
            }
          />
        </StatGrid>
      )}

      <Section
        title="Open positions"
        description="Marked at the live price while the market is open."
      >
        <Panel title="Holdings" bodyFlush>
          {positions.isError ? (
            <ErrorState
              size="sm"
              message={errorMessage(positions.error)}
              onRetry={() => void positions.refetch()}
            />
          ) : (
            <Table
              columns={positionColumns}
              rows={positions.data ?? []}
              rowKey={(position) => position.symbol}
              loading={positions.isPending}
              defaultSort={{ id: "marketValue", direction: "desc" }}
              onRowClick={(position) => router.push(`/trade?symbol=${position.symbol}`)}
              caption="Every position you currently hold"
              empty={
                <EmptyState
                  title="You do not own anything yet"
                  description="Once you buy something it appears here with its cost, its current value and how far apart those two are."
                  action={{ label: "Place an order", onClick: () => router.push("/trade") }}
                />
              }
            />
          )}
        </Panel>
      </Section>

      <Section
        title="How it is spread"
        description="A position quietly becoming most of your account is the risk that catches people out."
      >
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <Panel title="By symbol">
            {bySymbol.length > 0 ? (
              <AllocationBreakdown
                slices={bySymbol}
                scale={symbolScale}
                caption="Allocation by symbol"
              />
            ) : (
              <p className="text-sm leading-relaxed text-muted">
                Nothing to split up yet. Once you hold two or more names, this shows how
                lopsided the split is.
              </p>
            )}
          </Panel>
          <Panel title="By asset class">
            {byAssetClass.length > 0 ? (
              <AllocationBreakdown
                slices={byAssetClass}
                caption="Allocation by asset class"
              />
            ) : (
              <p className="text-sm leading-relaxed text-muted">
                Stocks trade on weekday market hours; crypto trades around the clock. When
                you hold both, the split shows up here.
              </p>
            )}
          </Panel>
        </div>
      </Section>

      <Section
        title="Closed trades"
        description="Finished round trips, with what each one actually earned after fees."
      >
        <Panel title="Trade history" bodyFlush>
          {trades.isError ? (
            <ErrorState
              size="sm"
              message={errorMessage(trades.error)}
              onRetry={() => void trades.refetch()}
            />
          ) : (
            <Table
              columns={tradeColumns}
              rows={trades.data ?? []}
              rowKey={(trade) => trade.id}
              loading={trades.isPending}
              defaultSort={{ id: "closed", direction: "desc" }}
              caption="Positions you have opened and then closed"
              empty={
                <EmptyState
                  title="No closed trades yet"
                  description="A trade lands here when you sell something you bought. That is also what makes the win rate and profit factor on Analytics start working."
                />
              }
            />
          )}
        </Panel>
        {trades.data && trades.data.length > 0 && summary ? (
          <p className="mt-3 text-xs text-muted">
            {trades.data.length} closed trade{trades.data.length === 1 ? "" : "s"} ·{" "}
            {formatSignedCurrency(summary.realizedPnl)} realized ·{" "}
            {formatCurrency(summary.totalFees)} paid in fees ·{" "}
            {formatPercent(summary.totalPnlPercent)} on the account since you started.
          </p>
        ) : null}
      </Section>

      <Section
        title="Account"
        description="The rules this sandbox plays by, and the button that starts you over."
      >
        <SettingsPanel />
      </Section>
    </Page>
  );
}
