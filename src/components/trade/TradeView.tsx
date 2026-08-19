"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AssetPill, Badge, Button, Card, CardBody, Delta, Skeleton } from "@/components/ui";
import { Page, useSymbolSelect } from "@/components/shell";
import { useQuote } from "@/lib/hooks";
import { formatCurrency } from "@/lib/format";
import type { Instrument, OrderSide } from "@/lib/types";
import { MarketStateNotice } from "./MarketStateNotice";
import { OpenOrdersPanel } from "./OpenOrdersPanel";
import { OrderHistoryPanel } from "./OrderHistoryPanel";
import { OrderTicket } from "./OrderTicket";
import { instrumentHref } from "./helpers";

/**
 * The trading desk. The ticket owns the order; this owns the two things the
 * ticket has to agree with the rest of the app about — which symbol, and which
 * side — because both can arrive from a link or the Ctrl-K palette.
 */
export function TradeView() {
  const params = useSearchParams();
  const router = useRouter();

  const [symbol, setSymbol] = useState("");
  const [side, setSide] = useState<OrderSide>("buy");

  // The URL is the entry point, not the source of truth: once the ticket is
  // open the trader can change symbol freely without rewriting history.
  useEffect(() => {
    const fromUrl = params.get("symbol");
    if (fromUrl) setSymbol(fromUrl.toUpperCase());
    const sideParam = params.get("side");
    if (sideParam === "buy" || sideParam === "sell") setSide(sideParam);
  }, [params]);

  const onPick = useCallback((instrument: Instrument) => setSymbol(instrument.symbol), []);
  useSymbolSelect(onPick);

  const { quote, isPending } = useQuote(symbol || null);

  return (
    <Page
      title="Trade"
      description="Place a paper order. Nothing is real except the prices — and the habits."
    >
      <MarketStateNotice symbol={symbol} className="mb-4" />

      {symbol ? (
        <Card className="mb-4">
          <CardBody>
            <div className="flex flex-wrap items-center justify-between gap-4">
              {isPending && !quote ? (
                <Skeleton className="h-10 w-72" label={`Loading ${symbol} price`} />
              ) : quote ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="num text-lg font-semibold text-text">{quote.symbol}</span>
                  <span className="text-sm text-muted">{quote.name}</span>
                  <AssetPill assetClass={quote.assetClass} />
                  <span className="num text-lg text-text">{formatCurrency(quote.price)}</span>
                  <Delta value={quote.change} percent={quote.changePercent} size="sm" />
                  {quote.stale ? <Badge tone="warn" size="sm">Delayed</Badge> : null}
                </div>
              ) : (
                <p className="text-sm text-muted">
                  No live price for <span className="num">{symbol}</span> yet. Check the symbol —
                  crypto ends in -USD.
                </p>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => router.push(instrumentHref(symbol))}
              >
                View research
              </Button>
            </div>
          </CardBody>
        </Card>
      ) : null}

      <OrderTicket
        symbol={symbol}
        onSymbolChange={setSymbol}
        side={side}
        onSideChange={setSide}
      />

      <OpenOrdersPanel className="mt-4" />
      <OrderHistoryPanel className="mt-4" />
    </Page>
  );
}
