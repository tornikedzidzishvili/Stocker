"use client";

import { Page } from "@/components/shell";
import { MarketStateNotice, MoversPanel, SearchPanel, WatchlistPanel } from "@/components/trade";

export default function MarketsPage() {
  return (
    <Page
      title="Markets"
      description="Look around before you trade. Search anything, see what moved today, and keep the things you are following in one place."
    >
      <MarketStateNotice className="mb-4" />
      <SearchPanel />
      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <MoversPanel />
        <WatchlistPanel />
      </div>
    </Page>
  );
}
