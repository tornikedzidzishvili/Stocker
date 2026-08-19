import { Suspense } from "react";
import { Page } from "@/components/shell";
import { Skeleton } from "@/components/ui";
import { TradeView } from "@/components/trade";

/**
 * `TradeView` reads `?symbol=`, so it needs a Suspense boundary — without one
 * the whole route would be forced to client-render.
 */
export default function TradePage() {
  return (
    <Suspense
      fallback={
        <Page title="Trade" description="Place a paper order.">
          <Skeleton className="h-96 w-full" label="Loading the order ticket" />
        </Page>
      }
    >
      <TradeView />
    </Suspense>
  );
}
