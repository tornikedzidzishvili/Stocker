"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AssetPill,
  Badge,
  Button,
  Card,
  CardBody,
  Delta,
  ErrorState,
  Panel,
  Skeleton,
  Stat,
  StatGrid,
} from "@/components/ui";
import { Page } from "@/components/shell";
import { PriceChart, RangeTabs } from "@/components/chart";
import { errorMessage, useCandles, useQuote } from "@/lib/hooks";
import { formatCompact, formatCurrency, formatDateTime } from "@/lib/format";
import type { CandleRange, Candle } from "@/lib/types";
import { MarketStateNotice } from "./MarketStateNotice";
import { PositionCard } from "./PositionCard";
import { ProfilePanel } from "./ProfilePanel";
import { WatchStar } from "./WatchStar";
import { tradeHref } from "./helpers";

const NO_CANDLES: Candle[] = [];

/** The research view: price history, the day so far, and what the thing is. */
export function InstrumentDetail({ symbol }: { symbol: string }) {
  const router = useRouter();
  const [range, setRange] = useState<CandleRange>("1M");

  const quoteQuery = useQuote(symbol);
  const quote = quoteQuery.quote;
  const candles = useCandles(symbol, range);

  return (
    <Page
      title={symbol}
      description={
        quote ? (
          <span className="flex flex-wrap items-center gap-2">
            <span>{quote.name}</span>
            <AssetPill assetClass={quote.assetClass} />
            {quote.stale ? <Badge tone="warn" size="sm">Delayed price</Badge> : null}
          </span>
        ) : (
          "Loading this instrument."
        )
      }
      actions={
        <>
          <WatchStar symbol={symbol} size="md" stopPropagation={false} />
          <Button variant="primary" onClick={() => router.push(tradeHref(symbol, "buy"))}>
            Buy
          </Button>
          <Button variant="secondary" onClick={() => router.push(tradeHref(symbol, "sell"))}>
            Sell
          </Button>
        </>
      }
    >
      <MarketStateNotice symbol={symbol} className="mb-4" />

      {quoteQuery.isError ? (
        <ErrorState
          title="Could not load this instrument"
          message={errorMessage(quoteQuery.error)}
          onRetry={() => void quoteQuery.refetch()}
        />
      ) : (
        <>
          <Card>
            <CardBody>
              {quoteQuery.isPending || !quote ? (
                <Skeleton className="h-16 w-64" label={`Loading ${symbol} price`} />
              ) : (
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="label">Last price</p>
                    <p className="num mt-1 text-3xl font-semibold leading-none text-text">
                      {formatCurrency(quote.price)}
                    </p>
                    <div className="mt-2">
                      <Delta value={quote.change} percent={quote.changePercent} size="md" />
                    </div>
                  </div>
                  <p className="text-xs text-muted">
                    As of <span className="num">{formatDateTime(quote.timestamp)}</span>
                  </p>
                </div>
              )}
            </CardBody>
          </Card>

          <Panel
            className="mt-4"
            title="Price history"
            description="Each candle shows the open, high, low and close for its period. Volume is the bar underneath."
            actions={<RangeTabs value={range} onValueChange={setRange} />}
            bodyFlush
          >
            <div className="border-t border-border bg-surface-sunken px-2 py-2">
              {candles.isError ? (
                <div className="p-4">
                  <ErrorState
                    message={errorMessage(candles.error)}
                    onRetry={() => void candles.refetch()}
                  />
                </div>
              ) : candles.isPending ? (
                <Skeleton className="h-[420px] w-full" label={`Loading ${symbol} chart`} />
              ) : (candles.data ?? NO_CANDLES).length === 0 ? (
                <div className="flex h-[420px] items-center justify-center px-6 text-center text-sm text-muted">
                  No price history for this range.
                </div>
              ) : (
                <PriceChart
                  candles={candles.data ?? NO_CANDLES}
                  ariaLabel={`${symbol} candlestick chart, ${range}`}
                />
              )}
            </div>
          </Panel>

          <Panel className="mt-4" title="The day so far" description="Where the price has been since the session opened.">
              <StatGrid columns={5}>
                <Stat
                  size="sm"
                  label="Open"
                  loading={quoteQuery.isPending}
                  value={quote ? formatCurrency(quote.dayOpen) : "--"}
                />
                <Stat
                  size="sm"
                  label="Day high"
                  loading={quoteQuery.isPending}
                  value={quote ? formatCurrency(quote.dayHigh) : "--"}
                />
                <Stat
                  size="sm"
                  label="Day low"
                  loading={quoteQuery.isPending}
                  value={quote ? formatCurrency(quote.dayLow) : "--"}
                />
                <Stat
                  size="sm"
                  label="Previous close"
                  explain="previous-close"
                  loading={quoteQuery.isPending}
                  value={quote ? formatCurrency(quote.previousClose) : "--"}
                />
                <Stat
                  size="sm"
                  label="Volume"
                  explain="volume"
                  loading={quoteQuery.isPending}
                  value={quote ? formatCompact(quote.volume) : "--"}
                />
              </StatGrid>
          </Panel>

          <PositionCard symbol={symbol} className="mt-4" />
          <ProfilePanel symbol={symbol} className="mt-4" />
        </>
      )}
    </Page>
  );
}
