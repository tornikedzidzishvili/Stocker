"use client";

import { useState } from "react";
import { EmptyState, ErrorState, Panel, Tabs } from "@/components/ui";
import { errorMessage, useMovers } from "@/lib/hooks";
import type { Quote } from "@/lib/types";
import { QuoteTable } from "./QuoteTable";

type MoverTab = "gainers" | "losers" | "actives" | "crypto";

const TABS: ReadonlyArray<{ value: MoverTab; label: string }> = [
  { value: "gainers", label: "Gainers" },
  { value: "losers", label: "Losers" },
  { value: "actives", label: "Most active" },
  { value: "crypto", label: "Crypto" },
];

const DESCRIPTIONS: Record<MoverTab, string> = {
  gainers: "The biggest risers today. A big move is a reason to look, not a reason to buy.",
  losers: "The biggest fallers today. Cheap is not the same as good value.",
  actives: "Where the most shares changed hands today.",
  crypto: "Crypto trades around the clock, so these keep moving after the stock market shuts.",
};

const EMPTY: Quote[] = [];

/** Discovery: what moved today, split the way a beginner reads the market. */
export function MoversPanel() {
  const [tab, setTab] = useState<MoverTab>("gainers");
  const movers = useMovers();

  const rows = movers.data?.[tab] ?? EMPTY;

  return (
    <Panel
      title="Today's movers"
      description={DESCRIPTIONS[tab]}
      bodyFlush
      actions={
        <Tabs<MoverTab>
          ariaLabel="Mover category"
          variant="segmented"
          size="sm"
          items={TABS}
          value={tab}
          onValueChange={setTab}
        />
      }
    >
      {movers.isError ? (
        <div className="p-4">
          <ErrorState message={errorMessage(movers.error)} onRetry={() => void movers.refetch()} />
        </div>
      ) : (
        <QuoteTable
          quotes={rows}
          loading={movers.isPending}
          caption={`Today's ${tab}`}
          watchColumn
          empty={
            <EmptyState
              size="sm"
              title="Nothing to show yet"
              description="Market data for this list has not arrived. Try again in a moment."
            />
          }
        />
      )}
    </Panel>
  );
}
