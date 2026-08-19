import { handle } from "@/lib/api";
import { getPortfolioSummary } from "@/lib/engine/portfolio";
import { ensureTodaySnapshot } from "@/lib/engine/snapshot";

export async function GET() {
  return handle(async () => {
    // Keeps the equity curve building even if the trader never opens /analytics.
    await ensureTodaySnapshot();
    return getPortfolioSummary();
  });
}
