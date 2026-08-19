"use client";

import { cn, formatCurrency } from "@/lib/format";
import { Delta, Explain, Skeleton } from "@/components/ui";
import { errorMessage, useMarketStatus, usePortfolio } from "@/lib/hooks";
import { MarketClock } from "./MarketClock";
import { SessionRibbon } from "./SessionRibbon";
import { SymbolSearchTrigger } from "./SymbolSearch";

function Figure({
  label,
  explain,
  children,
  emphasis = false,
}: {
  label: string;
  explain: string;
  children: React.ReactNode;
  emphasis?: boolean;
}) {
  return (
    <div className="min-w-0">
      <div className="label">
        <Explain term={explain}>{label}</Explain>
      </div>
      <div
        className={cn(
          "num mt-0.5 font-medium tracking-tight",
          emphasis ? "text-xl text-text" : "text-base text-text",
        )}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * The account, always on screen. Three numbers and the session state: what the
 * account is worth, what it did today, and what is still spendable. Everything
 * else in the app is a detour from these.
 */
export function AccountStrip({ className }: { className?: string }) {
  const status = useMarketStatus();
  const portfolio = usePortfolio();

  return (
    <header
      className={cn(
        "sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur-md",
        className,
      )}
    >
      <SessionRibbon state={status.data?.stock} />

      {/* The strip must never push the page sideways. Two things make that work:
          the figures cluster carries `min-w-0` (a flex item defaults to
          `min-width: auto` and would otherwise refuse to shrink below its
          content), and it wraps rather than truncates — the money is the last
          thing to give ground, so the search field and clock degrade first. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 lg:gap-x-6 lg:px-6">
        {portfolio.isPending ? (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2 lg:gap-x-8">
            <div>
              <Skeleton className="h-3 w-20" label="Loading your account" />
              <Skeleton className="mt-1.5 h-6 w-28" />
            </div>
            <div>
              <Skeleton className="h-3 w-16" />
              <Skeleton className="mt-1.5 h-5 w-24" />
            </div>
            <div>
              <Skeleton className="h-3 w-12" />
              <Skeleton className="mt-1.5 h-5 w-24" />
            </div>
          </div>
        ) : portfolio.isError || !portfolio.data ? (
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-text">Account unavailable</p>
            <p className="text-xs text-muted">{errorMessage(portfolio.error)}</p>
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2 lg:gap-x-8">
            <Figure label="Total equity" explain="equity" emphasis>
              {formatCurrency(portfolio.data.totalEquity)}
            </Figure>

            <div className="min-w-0">
              <div className="label">
                <Explain term="day-pnl">Today</Explain>
              </div>
              <div className="mt-1">
                <Delta
                  value={portfolio.data.dayPnl}
                  percent={portfolio.data.dayPnlPercent}
                  size="md"
                />
              </div>
            </div>

            <Figure label="Cash" explain="buying-power">
              {formatCurrency(portfolio.data.cash)}
            </Figure>

            {portfolio.data.reservedCash > 0 ? (
              <Figure label="Reserved" explain="reserved-cash">
                <span className="text-muted">
                  {formatCurrency(portfolio.data.reservedCash)}
                </span>
              </Figure>
            ) : null}
          </div>
        )}

        <div className="flex shrink-0 items-center gap-2 lg:gap-4">
          <SymbolSearchTrigger />
          <MarketClock />
        </div>
      </div>
    </header>
  );
}
