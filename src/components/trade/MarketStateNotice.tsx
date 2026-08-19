"use client";

import { Clock } from "lucide-react";
import { Explain } from "@/components/ui";
import { useMarketStatus } from "@/lib/hooks";
import { cn, formatDateTime } from "@/lib/format";
import type { MarketState } from "@/lib/types";
import { isCryptoSymbol } from "./helpers";

export interface MarketStateNoticeProps {
  /** When given, the copy is about this instrument specifically. */
  symbol?: string;
  className?: string;
}

const PHRASE: Record<MarketState, string> = {
  open: "The stock market is open.",
  pre: "The stock market has not opened yet — this is pre-market.",
  post: "The stock market has closed for the day — this is after-hours.",
  closed: "The stock market is closed.",
};

/**
 * Says out loud what "closed" means for an order, because the surprising part
 * of a paper-trading sandbox is an order that is accepted but does not fill.
 */
export function MarketStateNotice({ symbol, className }: MarketStateNoticeProps) {
  const status = useMarketStatus();
  const state = status.data?.stock;
  if (!state || state === "open") return null;

  const crypto = symbol ? isCryptoSymbol(symbol) : false;
  const nextOpen = status.data?.nextOpen;

  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-md border border-warn/30 bg-warn-quiet px-3 py-2.5 text-sm",
        className,
      )}
      role="status"
    >
      <Clock className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
      <p className="text-text">
        <span className="font-medium">{PHRASE[state]}</span>{" "}
        {crypto ? (
          <>Crypto trades around the clock, so this order can still fill right now.</>
        ) : (
          <>
            A stock order placed now is queued and fills at the next open
            {nextOpen ? <> — <span className="num">{formatDateTime(nextOpen)}</span></> : null}. It
            has not failed; it is waiting. See{" "}
            <Explain term="market-hours">market hours</Explain>.
          </>
        )}
      </p>
    </div>
  );
}
