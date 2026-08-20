"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/format";
import { useEngineHeartbeat } from "@/lib/hooks";
import { AccountStrip } from "./AccountStrip";
import { Sidebar } from "./Sidebar";

/**
 * The frame every page renders inside: a fixed nav rail, the persistent
 * account strip, and the page's own scroll region.
 *
 * It also runs the engine heartbeat. Fills no longer depend on this: a
 * background worker (`src/lib/engine/worker.ts`, started from
 * `src/instrumentation.ts`) ticks server-side every ~45s, so resting orders
 * fill whether or not anyone has the app open. The heartbeat is here for
 * responsiveness — it makes a fill appear in the tab you are actually looking
 * at right away, instead of up to a worker interval later. Mounting it here
 * means it runs on every page and exactly once.
 */
export function AppShell({ children }: { children: ReactNode }) {
  useEngineHeartbeat();

  return (
    <div className="flex min-h-dvh bg-bg">
      <Sidebar className="sticky top-0 hidden md:flex" />
      <div className="flex min-w-0 flex-1 flex-col">
        <AccountStrip />
        <main id="main" className="flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}

export interface PageProps {
  title: string;
  /** One plain sentence saying what this page is for. */
  description?: ReactNode;
  /** Controls on the title row. */
  actions?: ReactNode;
  /** Full-bleed content under the header, e.g. a tab bar. */
  toolbar?: ReactNode;
  className?: string;
  children: ReactNode;
}

/**
 * Standard page scaffold. Use it for every route so headings, gutters and the
 * max width stay identical from page to page.
 */
export function Page({
  title,
  description,
  actions,
  toolbar,
  className,
  children,
}: PageProps) {
  return (
    <div className={cn("mx-auto w-full max-w-[1440px] px-6 py-6", className)}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-text">{title}</h1>
          {description ? (
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </div>
      {toolbar ? <div className="mt-4">{toolbar}</div> : null}
      <div className="mt-5">{children}</div>
    </div>
  );
}

/** A titled band inside a page, for grouping panels. */
export function Section({
  title,
  description,
  actions,
  className,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("mt-8 first:mt-0", className)}>
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-text">{title}</h2>
          {description ? <p className="mt-0.5 text-xs text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}
