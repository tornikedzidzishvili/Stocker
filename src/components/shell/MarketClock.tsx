"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/format";
import { Skeleton } from "@/components/ui";
import { useMarketStatus } from "@/lib/hooks";
import type { MarketState } from "@/lib/types";

/** `short` is what survives on a narrow strip — a word, never just the dot,
 *  so the session state is never carried by colour alone. */
const STATE_COPY: Record<
  MarketState,
  { label: string; short: string; tone: string; dot: string }
> = {
  open: { label: "Market open", short: "Open", tone: "text-gain", dot: "bg-gain" },
  pre: { label: "Pre-market", short: "Pre", tone: "text-warn", dot: "bg-warn" },
  post: { label: "After hours", short: "Post", tone: "text-warn", dot: "bg-warn" },
  closed: { label: "Market closed", short: "Closed", tone: "text-muted", dot: "bg-faint" },
};

/** `3h 12m`, counting down. Returns null once the target is in the past. */
function useCountdown(target: number | undefined): string | null {
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    if (!target) {
      setText(null);
      return;
    }
    const render = () => {
      const remaining = target - Date.now();
      if (remaining <= 0) {
        setText(null);
        return;
      }
      const minutes = Math.floor(remaining / 60_000);
      const days = Math.floor(minutes / 1440);
      const hours = Math.floor((minutes % 1440) / 60);
      const mins = minutes % 60;
      if (days > 0) setText(`${days}d ${hours}h`);
      else if (hours > 0) setText(`${hours}h ${mins}m`);
      else setText(`${mins}m`);
    };
    render();
    const id = setInterval(render, 30_000);
    return () => clearInterval(id);
  }, [target]);

  return text;
}

/**
 * Whether the venue is trading, and how long until that changes. The countdown
 * is the part a learner actually uses — "closes in 42m" is what turns an
 * abstract schedule into a decision.
 */
export function MarketClock({ className }: { className?: string }) {
  const { data, isPending, isError } = useMarketStatus();
  const isOpen = data?.stock === "open";
  const countdown = useCountdown(isOpen ? data?.nextClose : data?.nextOpen);

  if (isPending) {
    return (
      <div className={cn("flex shrink-0 flex-col items-end gap-1", className)}>
        <Skeleton className="h-3.5 w-12 lg:w-24" label="Checking market hours" />
        <Skeleton className="hidden h-3 w-16 lg:block" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className={cn("shrink-0 text-right", className)} title="Market hours unavailable">
        <p className="whitespace-nowrap text-xs font-medium text-muted">
          <span className="lg:hidden">No hours</span>
          <span className="hidden lg:inline">Market hours unavailable</span>
        </p>
        <p className="hidden whitespace-nowrap text-2xs text-faint lg:block">Trading still works</p>
        <span className="sr-only">Market hours unavailable. Trading still works.</span>
      </div>
    );
  }

  const copy = STATE_COPY[data.stock];

  return (
    // Narrow viewports drop the words, then the countdown, keeping the dot.
    // The label stays available to assistive tech and as a tooltip, so the
    // session state is never carried by colour alone.
    <div className={cn("shrink-0 text-right", className)} title={copy.label}>
      <p className={cn("flex items-center justify-end gap-1.5 text-xs font-medium", copy.tone)}>
        <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", copy.dot)} />
        <span className="whitespace-nowrap lg:hidden">{copy.short}</span>
        <span className="hidden whitespace-nowrap lg:inline">{copy.label}</span>
        <span className="sr-only lg:hidden">{copy.label}</span>
      </p>
      <p className="num mt-0.5 hidden whitespace-nowrap text-2xs text-faint lg:block">
        {countdown ? (isOpen ? `Closes in ${countdown}` : `Opens in ${countdown}`) : " "}
      </p>
    </div>
  );
}
