"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LineChart } from "lucide-react";
import { Page, Section } from "@/components/shell";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Panel,
  Skeleton,
  StatGrid,
  StatTile,
  Table,
  buildSeriesScale,
  type Column,
} from "@/components/ui";
import { AllocationBreakdown } from "@/components/analytics/AllocationBreakdown";
import { EquityBenchmarkChart } from "@/components/analytics/EquityBenchmarkChart";
import { InsightCard } from "@/components/analytics/InsightCard";
import { Define } from "@/components/analytics/Define";
import { Metric, MetricGrid } from "@/components/analytics/Metric";
import { PnlBar } from "@/components/analytics/PnlBar";
import { errorMessage, useAnalytics, useSettings } from "@/lib/hooks";
import {
  formatCurrency,
  formatDuration,
  formatPercent,
  formatSignedCurrency,
  pnlColor,
} from "@/lib/format";
import type { AnalyticsResponse } from "@/lib/types";

type SymbolRow = AnalyticsResponse["symbolPerformance"][number];

const pctSigned = (value: number) => formatPercent(value);
const pctPlain = (value: number) => `${value.toFixed(2)}%`;
const decline = (value: number) => (value === 0 ? "0.00%" : `-${value.toFixed(2)}%`);
const ratio = (value: number) => value.toFixed(2);
const count = (value: number) => value.toLocaleString("en-US");

export default function AnalyticsPage() {
  const router = useRouter();
  const settings = useSettings();
  const benchmarkSymbol = settings.data?.benchmarkSymbol ?? "SPY";
  const analytics = useAnalytics(benchmarkSymbol);
  const data = analytics.data;

  // Built from the unfiltered symbol list so a colour always belongs to the
  // same symbol, whichever breakdown is on screen.
  const symbolScale = useMemo(
    () => buildSeriesScale(data?.allocationBySymbol.map((slice) => slice.label) ?? []),
    [data],
  );

  if (analytics.isError) {
    return (
      <Page title="Analytics" description="What your trading is actually doing.">
        <ErrorState
          message={errorMessage(analytics.error)}
          onRetry={() => void analytics.refetch()}
        />
      </Page>
    );
  }

  if (analytics.isPending || !data) {
    return (
      <Page title="Analytics" description="What your trading is actually doing.">
        <div className="space-y-4">
          <Skeleton className="h-[26rem] w-full" label="Loading your analytics" />
          <Skeleton className="h-56 w-full" />
        </div>
      </Page>
    );
  }

  const { performance, stats, benchmark, insights } = data;
  const hasCurve = data.equityCurve.length >= 2;
  const hasTrades = stats.totalTrades > 0;
  const maxContribution = Math.max(
    0,
    ...data.symbolPerformance.map((row) => Math.abs(row.totalPnl)),
  );

  const symbolColumns: Column<SymbolRow>[] = [
    {
      id: "symbol",
      header: "Symbol",
      width: "w-28",
      cell: (row) => <span className="num font-medium text-text">{row.symbol}</span>,
      sortValue: (row) => row.symbol,
    },
    {
      id: "contribution",
      header: "Contribution",
      width: "w-40",
      cell: (row) => <PnlBar value={row.totalPnl} max={maxContribution} />,
    },
    {
      id: "realized",
      header: "Realized",
      explain: "realized-pnl",
      numeric: true,
      secondary: true,
      cell: (row) => (
        <span className={pnlColor(row.realizedPnl)}>{formatSignedCurrency(row.realizedPnl)}</span>
      ),
      sortValue: (row) => row.realizedPnl,
    },
    {
      id: "unrealized",
      header: "Unrealized",
      explain: "unrealized-pnl",
      numeric: true,
      secondary: true,
      cell: (row) => (
        <span className={pnlColor(row.unrealizedPnl)}>
          {formatSignedCurrency(row.unrealizedPnl)}
        </span>
      ),
      sortValue: (row) => row.unrealizedPnl,
    },
    {
      id: "total",
      header: "Total P&L",
      numeric: true,
      cell: (row) => (
        <span className={`font-medium ${pnlColor(row.totalPnl)}`}>
          {formatSignedCurrency(row.totalPnl)}
        </span>
      ),
      sortValue: (row) => row.totalPnl,
    },
    {
      id: "trades",
      header: "Trades",
      numeric: true,
      width: "w-20",
      cell: (row) => count(row.trades),
      sortValue: (row) => row.trades,
    },
  ];

  return (
    <Page
      title="Analytics"
      description="How your trading is actually doing — every number here is explained, and the ones that need more history say so."
      actions={
        <Button variant="ghost" size="sm" onClick={() => void analytics.refetch()}>
          Refresh
        </Button>
      }
    >
      <Section
        title={`You versus ${benchmarkSymbol}`}
        description="The question that matters most while you are learning: are you beating simply buying the index?"
      >
        <Panel
          title="Equity curve, indexed to 100"
          description={`Both lines start at 100 on your first day, so they share one scale. Above ${benchmarkSymbol} means your trading added something.`}
        >
          {benchmark ? (
            <>
              <StatGrid columns={3} className="mb-5">
                <StatTile
                  label="Your return"
                  value={
                    <span className={pnlColor(benchmark.portfolioReturnPercent)}>
                      {formatPercent(benchmark.portfolioReturnPercent)}
                    </span>
                  }
                />
                <StatTile
                  label={`${benchmarkSymbol} return`}
                  explain="benchmark"
                  value={formatPercent(benchmark.benchmarkReturnPercent)}
                />
                <StatTile
                  label="Alpha"
                  explain="alpha"
                  value={
                    <span className={pnlColor(benchmark.alphaPercent)}>
                      {formatPercent(benchmark.alphaPercent)}
                    </span>
                  }
                  delta={
                    <span className="text-xs text-muted">
                      {benchmark.alphaPercent > 0
                        ? `You are ahead of ${benchmarkSymbol}.`
                        : benchmark.alphaPercent < 0
                          ? `Buying ${benchmarkSymbol} would have done better.`
                          : `Dead level with ${benchmarkSymbol}.`}
                    </span>
                  }
                />
              </StatGrid>
              {benchmark.series.length >= 2 ? (
                <EquityBenchmarkChart
                  series={benchmark.series}
                  benchmarkSymbol={benchmarkSymbol}
                />
              ) : (
                <EmptyState
                  size="sm"
                  icon={<LineChart aria-hidden className="size-5" />}
                  title="The curve starts tomorrow"
                  description={`Your account has one day of history, which is a dot rather than a line. Come back after the next market close and this will plot you against ${benchmarkSymbol}.`}
                />
              )}
            </>
          ) : (
            <EmptyState
              size="sm"
              title="No benchmark to compare against yet"
              description={`${benchmarkSymbol} data was not available for your account's history. You can pick a different benchmark in the portfolio settings.`}
            />
          )}
        </Panel>
      </Section>

      <Section
        title="Coaching"
        description="Plain-language observations drawn from your own numbers — not advice, just what the data says."
      >
        {insights.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {insights.map((insight) => (
              <InsightCard key={insight.id} insight={insight} />
            ))}
          </div>
        ) : (
          <Panel
            title="Nothing to coach on yet"
            description="Coaching needs something to look at."
          >
            <p className="text-sm leading-relaxed text-muted">
              Once you hold a few positions and close a few trades, this is where Stocker
              points out patterns you might not notice yourself — a position quietly
              growing into most of your account, fees eating your edge, or a losing streak
              worth pausing on. Nothing fires as filler: every card here is backed by a
              real number from your account.
            </p>
            <div className="mt-4">
              <Button size="sm" onClick={() => router.push("/trade")}>
                Place your first order
              </Button>
            </div>
          </Panel>
        )}
      </Section>

      <Section
        title="Performance"
        description="How the account as a whole has behaved. Hover any label for what it means."
      >
        <Panel title="Returns and risk" bodyFlush>
          <MetricGrid columns={4}>
            <Metric
              label="Total return"
              define={{
                title: "Total return",
                body: "How much your account has grown or shrunk since you started, as a percentage of the money you began with.",
              }}
              value={performance.totalReturnPercent}
              format={pctSigned}
              signed
              pending="Appears as soon as your equity moves."
            />
            <Metric
              label="CAGR"
              explain="cagr"
              value={performance.cagr}
              format={pctSigned}
              signed
              pending="Needs 30 days of history — annualising a few days would be a fantasy."
            />
            <Metric
              label="Volatility"
              explain="volatility"
              value={performance.volatility}
              format={pctPlain}
              pending="Needs several days of daily returns to measure the swing."
            />
            <Metric
              label="Sharpe ratio"
              explain="sharpe-ratio"
              value={performance.sharpeRatio}
              format={ratio}
              pending="Needs enough daily returns for the swing to be measurable."
            />
            <Metric
              label="Sortino ratio"
              explain="sortino-ratio"
              value={performance.sortinoRatio}
              format={ratio}
              pending="Needs enough daily returns, and at least one down day."
            />
            <Metric
              label="Max drawdown"
              explain="max-drawdown"
              value={performance.maxDrawdown}
              format={decline}
              pending="Appears once your equity has had a peak to fall from."
              note={performance.maxDrawdown === 0 ? "You have never been below a previous high." : undefined}
            />
            <Metric
              label="Current drawdown"
              explain="drawdown"
              value={performance.currentDrawdown}
              format={decline}
              pending="Appears once your equity has a peak to measure against."
              note={performance.currentDrawdown === 0 ? "You are at your all-time high." : undefined}
            />
            <Metric
              label="Best day"
              define={{
                title: "Best day",
                body: "Your single strongest day, measured as the percentage your whole account moved between one close and the next.",
              }}
              value={performance.bestDayPercent}
              format={pctSigned}
              signed
              pending="Needs two closes to compare."
            />
            <Metric
              label="Worst day"
              define={{
                title: "Worst day",
                body: "Your single weakest day, measured as the percentage your whole account moved between one close and the next.",
              }}
              value={performance.worstDayPercent}
              format={pctSigned}
              signed
              pending="Needs two closes to compare."
            />
          </MetricGrid>
        </Panel>
      </Section>

      <Section
        title="Your trading"
        description="What your closed round trips add up to. This is the part you can actually change."
      >
        <Panel title="Trade statistics" bodyFlush={hasTrades}>
          {hasTrades ? (
            <MetricGrid columns={4}>
              <Metric
                label="Closed trades"
                define={{
                  title: "Closed trades",
                  body: "Round trips you have finished: a position opened and then sold. Open positions do not count until you close them.",
                }}
                value={stats.totalTrades}
                format={count}
                pending="Appears after your first sale."
              />
              <Metric
                label="Win rate"
                explain="win-rate"
                value={stats.winRate}
                format={pctPlain}
                pending="Appears after your first closed trade."
                note={`${stats.winningTrades} of ${stats.totalTrades} trades made money`}
              />
              <Metric
                label="Profit factor"
                explain="profit-factor"
                value={stats.profitFactor}
                format={(value) => (Number.isFinite(value) ? value.toFixed(2) : "∞")}
                allowNonFinite
                pending="Appears after your first closed trade."
                note={
                  Number.isFinite(stats.profitFactor)
                    ? undefined
                    : "No losing trades yet, so there is nothing to divide by."
                }
              />
              <Metric
                label="Expectancy"
                explain="expectancy"
                value={stats.expectancy}
                format={formatSignedCurrency}
                signed
                pending="Appears after your first closed trade."
                note="What one average trade of yours is worth."
              />
              <Metric
                label="Average win"
                define={{
                  title: "Average win",
                  body: "The typical size of the trades that made money, in dollars. Compare it with your average loss — that ratio matters more than how often you are right.",
                }}
                value={stats.averageWin}
                format={formatCurrency}
                pending="Appears after your first winning trade."
              />
              <Metric
                label="Average loss"
                define={{
                  title: "Average loss",
                  body: "The typical size of the trades that lost money, in dollars. If it is bigger than your average win, a high win rate still will not save you.",
                }}
                value={stats.averageLoss}
                format={formatCurrency}
                pending="Appears after your first losing trade."
              />
              <Metric
                label="Largest win"
                define={{
                  title: "Largest win",
                  body: "Your single best closed trade. Worth checking whether it was your process or one lucky day.",
                }}
                value={stats.largestWin}
                format={formatSignedCurrency}
                signed
                pending="Appears after your first winning trade."
              />
              <Metric
                label="Largest loss"
                define={{
                  title: "Largest loss",
                  body: "Your single worst closed trade. The number to compare against your account size when you think about position sizing.",
                }}
                value={stats.largestLoss}
                format={formatSignedCurrency}
                signed
                pending="Appears after your first losing trade."
              />
              <Metric
                label="Longest win streak"
                define={{
                  title: "Longest win streak",
                  body: "The most profitable trades you closed back to back. Streaks feel like skill and are often just clustering.",
                }}
                value={stats.longestWinStreak}
                format={count}
                pending="Appears after your first winning trade."
              />
              <Metric
                label="Longest loss streak"
                define={{
                  title: "Longest loss streak",
                  body: "The most losing trades you closed back to back. Useful for knowing what a normal rough patch looks like for you.",
                }}
                value={stats.longestLossStreak}
                format={count}
                pending="Appears after your first losing trade."
              />
              <Metric
                label="Average hold"
                explain="holding-period"
                value={stats.averageHoldingHours}
                format={formatDuration}
                pending="Appears after your first closed trade."
              />
              <Metric
                label="Fees paid"
                define={{
                  title: "Fees paid",
                  body: "Commission and modelled slippage across every fill since you started. It comes straight out of your results.",
                }}
                value={stats.totalFeesPaid}
                format={formatCurrency}
                pending="Appears after your first fill."
              />
            </MetricGrid>
          ) : (
            <EmptyState
              size="sm"
              title="No closed trades yet"
              description="Win rate, profit factor, expectancy and streaks all need finished round trips — a position bought and then sold. Buy something, sell it, and this fills in."
            />
          )}
        </Panel>
      </Section>

      <Section
        title="Where your money is"
        description="Three ways of cutting the same pie. Concentration is the risk nobody notices until it matters."
      >
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <Panel title="By symbol" description="One name at a time.">
            {data.allocationBySymbol.length > 0 ? (
              <AllocationBreakdown
                slices={data.allocationBySymbol}
                scale={symbolScale}
                caption="Allocation by symbol"
              />
            ) : (
              <p className="text-sm leading-relaxed text-muted">
                You do not hold anything right now, so there is nothing to split up.
              </p>
            )}
          </Panel>
          <Panel title="By asset class" description="Stocks against crypto.">
            {data.allocationByAssetClass.length > 0 ? (
              <AllocationBreakdown
                slices={data.allocationByAssetClass}
                caption="Allocation by asset class"
              />
            ) : (
              <p className="text-sm leading-relaxed text-muted">
                Once you hold both stocks and crypto, this shows how the two split — they
                behave very differently.
              </p>
            )}
          </Panel>
          <Panel title="By sector" description="Which parts of the economy you own.">
            {data.allocationBySector.length > 0 ? (
              <AllocationBreakdown
                slices={data.allocationBySector}
                caption="Allocation by sector"
              />
            ) : (
              <p className="text-sm leading-relaxed text-muted">
                Sector shows up once you hold stocks. Owning five names in one sector is
                less{" "}
                <Define term="diversification">diversified</Define> than it looks.
              </p>
            )}
          </Panel>
        </div>
      </Section>

      <Section
        title="What each symbol contributed"
        description="Realized and unrealized profit per name, best first. The bar runs left of the line for a loss and right for a gain."
      >
        <Panel title="P&L by symbol" bodyFlush>
          <Table
            columns={symbolColumns}
            rows={data.symbolPerformance}
            rowKey={(row) => row.symbol}
            defaultSort={{ id: "total", direction: "desc" }}
            caption="Profit and loss contributed by each symbol you have traded"
            empty={
              <EmptyState
                size="sm"
                title="Nothing traded yet"
                description="Every symbol you buy shows up here with what it has made or cost you."
              />
            }
          />
        </Panel>
      </Section>

      {hasCurve ? null : (
        <p className="mt-6 text-xs leading-relaxed text-muted">
          Your account is new, so several numbers above are still blank on purpose.
          Stocker will not invent a Sharpe ratio out of one day of data — the blanks fill
          in on their own as history accumulates.{" "}
          <Badge tone="muted" size="sm">
            {data.equityCurve.length} day{data.equityCurve.length === 1 ? "" : "s"} of history
          </Badge>
        </p>
      )}
      <p className="mt-4 text-xs text-muted">
        Not sure what something means? Every term in Stocker is defined on the{" "}
        <Link href="/learn" className="text-accent underline-offset-2 hover:underline">
          Learn
        </Link>{" "}
        page.
      </p>
    </Page>
  );
}
