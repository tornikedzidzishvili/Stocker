"use client";

import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/format";
import { Tooltip } from "@/components/ui";
import type { MarketState } from "@/lib/types";

/** New York minutes-past-midnight for the boundaries of a US equity day. */
const PRE_OPEN = 4 * 60; // 04:00
const REGULAR_OPEN = 9 * 60 + 30; // 09:30
const REGULAR_CLOSE = 16 * 60; // 16:00
const POST_CLOSE = 20 * 60; // 20:00
const TRACK_MINUTES = POST_CLOSE - PRE_OPEN;

const nyFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  weekday: "short",
});

interface NyNow {
  minutes: number;
  weekday: string;
  label: string;
}

function readNewYorkClock(): NyNow {
  const parts = nyFormatter.formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "0";
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  return {
    minutes: hour * 60 + minute,
    weekday: get("weekday"),
    label: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")} ET`,
  };
}

export interface SessionRibbonProps {
  /** Live venue state from `/api/market/status`. Undefined while loading. */
  state: MarketState | undefined;
  className?: string;
}

/**
 * The trading day as a physical track: pre-market, the regular session, and
 * after hours, with a marker showing where the clock currently sits. A beginner
 * has to build an instinct for when the market is actually open — this is that
 * instinct, drawn once and always on screen.
 *
 * It is decoration only in the sense that the numbers beside it are decoration:
 * the geometry is the real 04:00-20:00 New York day, read from the browser's
 * time zone database, and the lit segment is the venue state the API reports.
 */
export function SessionRibbon({ state, className }: SessionRibbonProps) {
  // Rendered blank on the server; the clock only exists once we are in a
  // browser with a real time zone, which keeps hydration honest.
  const [now, setNow] = useState<NyNow | null>(null);

  useEffect(() => {
    const tick = () => setNow(readNewYorkClock());
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);

  const segments = useMemo(
    () => [
      {
        id: "pre",
        title: "Pre-market",
        from: PRE_OPEN,
        to: REGULAR_OPEN,
        active: state === "pre",
      },
      {
        id: "regular",
        title: "Regular session",
        from: REGULAR_OPEN,
        to: REGULAR_CLOSE,
        active: state === "open",
      },
      {
        id: "post",
        title: "After hours",
        from: REGULAR_CLOSE,
        to: POST_CLOSE,
        active: state === "post",
      },
    ],
    [state],
  );

  const weekend = now ? now.weekday === "Sat" || now.weekday === "Sun" : false;
  const markerPercent =
    now && now.minutes >= PRE_OPEN && now.minutes <= POST_CLOSE
      ? ((now.minutes - PRE_OPEN) / TRACK_MINUTES) * 100
      : null;

  const description = weekend
    ? "US stocks do not trade at the weekend. Orders you place now wait for Monday's open."
    : "US stocks trade 09:30 to 16:00 New York time. The bar shows the whole trading day; the marker is now.";

  return (
    <Tooltip
      width="md"
      placement="bottom"
      content={
        <span className="block">
          <span className="mb-1 block text-2xs font-semibold uppercase tracking-[0.08em] text-accent">
            Trading day{now ? ` · ${now.label}` : ""}
          </span>
          <span className="block text-muted">{description}</span>
        </span>
      }
    >
      <div
        role="img"
        aria-label={
          now
            ? `Trading day track. It is ${now.label}. The market is ${state ?? "unknown"}.`
            : "Trading day track"
        }
        className={cn("flex h-[3px] w-full cursor-help gap-px", className)}
      >
        {segments.map((segment) => {
          const share = ((segment.to - segment.from) / TRACK_MINUTES) * 100;
          const isRegular = segment.id === "regular";
          return (
            <div
              key={segment.id}
              style={{ width: `${share}%` }}
              className={cn(
                "relative h-full transition-colors duration-300",
                segment.active
                  ? isRegular
                    ? "bg-accent"
                    : "bg-accent/45"
                  : isRegular
                    ? "bg-border-strong"
                    : "bg-border",
              )}
            >
              {markerPercent !== null &&
              now &&
              now.minutes >= segment.from &&
              now.minutes < segment.to ? (
                <span
                  aria-hidden
                  style={{
                    left: `${((now.minutes - segment.from) / (segment.to - segment.from)) * 100}%`,
                  }}
                  className="absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-text ring-2 ring-bg"
                />
              ) : null}
            </div>
          );
        })}
      </div>
    </Tooltip>
  );
}
