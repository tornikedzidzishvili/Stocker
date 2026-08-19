"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, LineChart, Sparkles } from "lucide-react";
import { Page, Section } from "@/components/shell";
import {
  AssetPill,
  Button,
  Delta,
  EmptyState,
  ErrorState,
  Panel,
  Sparkline,
  StatGrid,
  StatTile,
  StatusPill,
  Table,
  type Column,
} from "@/components/ui";
import { EquityAreaChart } from "@/components/analytics/EquityAreaChart";
import { InsightCard } from "@/components/analytics/InsightCard";
import {
  errorMessage,
  useAnalytics,
  useOrders,
  usePortfolio,
  usePositions,
  useSettings,
} from "@/lib/hooks";
import {
  formatCurrency,
  formatDateTime,
  formatPercent,
  formatQuantity,
  formatSignedCurrency,
  pnlColor,
} from "@/lib/format";
import type { Order, Position } from "@/lib/types";

const TOP_POSITIONS = 5;

export default function DashboardPage() {
  const router = useRouter();
  const portfolio = usePortfolio();
  const positions = usePositions();
  const orders = useOrders({ limit: 6 });
  const settings = useSettings();
  const analytics = useAnalytics(settings.data?.benchmarkSymbol ?? "SPY");

  const summary = portfolio.data;
  const equityCurve = analytics.data?.equityCurve ?? [];
  const topInsight = analytics.data?.insights[0];
  const held = [...(positions.data ?? [])]
    .sort((a, b) => b.marketValue - a.marketValue)
    .slice(0, TOP_POSITIONS);
  const isNewAccount = (positions.data?.length ?? 0) === 0 && (orders.data?.length ?? 0) === 0;

  const positionColumns: Column<Position>[] = [
    {
      id: "symbol",
      header: "Symbol",
      cell: (position) => (
        <div className="flex items-center gap-2">
          <span className="num font-medium text-text">{position.symbol}</span>
          <AssetPill assetClass={position.assetClass} />
        </div>
      ),
      sortValue: (position) => position.symbol,
    },
    {
      id: "value",
      header: "Value",
      explain: "allocation",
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
          format="percent"
          size="sm"
          className="justify-end"
        />
      ),
      sortValue: (position) => position.dayPnl,
    },
  ];

  const orderColumns: Column<Order>[] = [
    {
      id: "symbol",
      header: "Symbol",
      cell: (order) => (
        <div className="min-w-0">
          <span className="num font-medium text-text">{order.symbol}</span>
          <p className="text-xs capitalize text-muted">
            {order.side} {formatQuantity(order.quantity)}
          </p>
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (order) => <StatusPill status={order.status} size="sm" />,
    },
    {
      id: "when",
      header: "When",
      numeric: true,
      cell: (order) => (
        <span className="text-xs text-muted">{formatDateTime(order.createdAt)}</span>
      ),
    },
  ];

  return (
    <Page
      title="Dashboard"
      description="Where your account stands today, and what moved it."
      actions={
        <Button size="sm" onClick={() => router.push("/trade")}>
          Place an order
        </Button>
      }
    >
      {portfolio.isError ? (
        <ErrorState
          message={errorMessage(portfolio.error)}
          onRetry={() => void portfolio.refetch()}
        />
      ) : (
        <StatGrid columns={4}>
          <StatTile
            label="Total equity"
            explain="equity"
            size="lg"
            loading={portfolio.isPending}
            value={summary ? formatCurrency(summary.totalEquity) : "--"}
            delta={
              summary ? (
                <Delta value={summary.totalPnl} percent={summary.totalPnlPercent} />
              ) : undefined
            }
            aside={
              equityCurve.length >= 2 ? (
                <Sparkline
                  data={equityCurve.map((point) => point.equity)}
                  ariaLabel="Your total equity over the life of the account"
                  fill
                />
              ) : undefined
            }
          />
          <StatTile
            label="Today"
            explain="day-pnl"
            loading={portfolio.isPending}
            value={
              summary ? (
                <span className={pnlColor(summary.dayPnl)}>
                  {formatSignedCurrency(summary.dayPnl)}
                </span>
              ) : (
                "--"
              )
            }
            delta={
              summary ? (
                <Delta value={summary.dayPnl} percent={summary.dayPnlPercent} format="percent" />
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
                    ? `${formatCurrency(summary.reservedCash)} reserved by waiting orders`
                    : "All of it is spendable"}
                </span>
              ) : undefined
            }
          />
          <StatTile
            label="Invested"
            explain="allocation"
            loading={portfolio.isPending}
            value={summary ? `${summary.investedPercent.toFixed(1)}%` : "--"}
            delta={
              summary ? (
                <span className="text-xs text-muted">
                  {summary.positionCount === 0
                    ? "Nothing bought yet"
                    : `${formatCurrency(summary.positionsValue)} across ${summary.positionCount} position${summary.positionCount === 1 ? "" : "s"}`}
                </span>
              ) : undefined
            }
          />
        </StatGrid>
      )}

      {isNewAccount ? (
        <Section
          title="Getting started"
          description="Your account is fresh. Here is the shortest route to something worth looking at."
        >
          <Panel
            title={`You have ${summary ? formatCurrency(summary.cash) : "$5,000"} of virtual money`}
            description="Nothing here is real, which is exactly the point — mistakes are free."
          >
            <ol className="space-y-3 text-sm leading-relaxed text-muted">
              <li>
                <span className="font-medium text-text">1. Find something to buy.</span>{" "}
                Press Ctrl-K anywhere, or browse{" "}
                <Link href="/markets" className="text-accent underline-offset-2 hover:underline">
                  Markets
                </Link>{" "}
                for the day&apos;s movers.
              </li>
              <li>
                <span className="font-medium text-text">2. Write down why.</span> The order
                ticket has a rationale field. It becomes a{" "}
                <Link href="/journal" className="text-accent underline-offset-2 hover:underline">
                  journal
                </Link>{" "}
                entry, so later you can check your reasoning against what actually happened.
              </li>
              <li>
                <span className="font-medium text-text">3. Come back here.</span> Once you
                hold something, this page shows what it is doing and{" "}
                <Link href="/analytics" className="text-accent underline-offset-2 hover:underline">
                  Analytics
                </Link>{" "}
                starts measuring you against the index.
              </li>
            </ol>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button size="sm" icon={<ArrowRight aria-hidden className="size-4" />} onClick={() => router.push("/trade")}>
                Open the order ticket
              </Button>
              <Button size="sm" variant="secondary" onClick={() => router.push("/learn")}>
                Learn the vocabulary first
              </Button>
            </div>
          </Panel>
        </Section>
      ) : null}

      <div className="mt-8 grid grid-cols-1 items-start gap-3 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title="Your equity"
          description="Cash plus the value of everything you hold, at each day's close."
          actions={
            <Link
              href="/analytics"
              className="text-xs text-accent underline-offset-2 hover:underline"
            >
              Full analytics
            </Link>
          }
        >
          {analytics.isError ? (
            <ErrorState
              size="sm"
              message={errorMessage(analytics.error)}
              onRetry={() => void analytics.refetch()}
            />
          ) : equityCurve.length >= 2 ? (
            <EquityAreaChart
              points={equityCurve}
              startingCapital={summary?.startingCapital}
              height={260}
            />
          ) : (
            <EmptyState
              size="sm"
              icon={<LineChart aria-hidden className="size-5" />}
              title="One day is a dot, not a curve"
              description="Stocker records your equity once per day. After the next market close there will be a line here worth reading."
            />
          )}
        </Panel>

        <div className="space-y-3">
          {topInsight ? (
            <InsightCard insight={topInsight} />
          ) : (
            <div className="rounded-lg border border-border bg-surface p-4 seam">
              <div className="flex items-center gap-1.5">
                <Sparkles aria-hidden className="size-3.5 text-accent" />
                <span className="label text-accent">Coaching</span>
              </div>
              <h3 className="mt-2 text-sm font-semibold text-text">
                Nothing to flag yet
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                Once you hold positions and close a few trades, Stocker starts pointing out
                patterns here — concentration, fee drag, losing streaks. It only speaks when
                a real number backs it up.
              </p>
            </div>
          )}
          <Panel title="Recent orders" description="What you have asked the market to do." bodyFlush>
            <Table
              columns={orderColumns}
              rows={orders.data ?? []}
              rowKey={(order) => order.id}
              loading={orders.isPending}
              caption="Your most recent orders"
              empty={
                <EmptyState
                  size="sm"
                  title="No orders yet"
                  description="Every order you place shows up here, filled or waiting."
                  action={{ label: "Place an order", onClick: () => router.push("/trade") }}
                />
              }
            />
          </Panel>
        </div>
      </div>

      <Section
        title="What you hold"
        description="Your largest positions, marked at the live price."
        actions={
          <Link
            href="/portfolio"
            className="text-xs text-accent underline-offset-2 hover:underline"
          >
            All positions
          </Link>
        }
      >
        <Panel title="Top positions" bodyFlush>
          {positions.isError ? (
            <ErrorState
              size="sm"
              message={errorMessage(positions.error)}
              onRetry={() => void positions.refetch()}
            />
          ) : (
            <Table
              columns={positionColumns}
              rows={held}
              rowKey={(position) => position.symbol}
              loading={positions.isPending}
              defaultSort={{ id: "value", direction: "desc" }}
              onRowClick={(position) => router.push(`/trade?symbol=${position.symbol}`)}
              caption="Your largest open positions"
              empty={
                <EmptyState
                  size="sm"
                  title="You do not own anything yet"
                  description="Buying one share of something you already have an opinion about is a good first move."
                  action={{ label: "Place an order", onClick: () => router.push("/trade") }}
                />
              }
            />
          )}
        </Panel>
      </Section>

      {summary && summary.positionCount > 0 ? (
        <p className="mt-4 text-xs text-muted">
          Realized {formatSignedCurrency(summary.realizedPnl)} · unrealized{" "}
          {formatSignedCurrency(summary.unrealizedPnl)} · {formatCurrency(summary.totalFees)} paid
          in fees · started with {formatCurrency(summary.startingCapital)} (
          {formatPercent(summary.totalPnlPercent)} since).
        </p>
      ) : null}
    </Page>
  );
}
