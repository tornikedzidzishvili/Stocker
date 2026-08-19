import { ok } from "@/lib/api";
import { listWatchlist, removeFromWatchlist } from "@/lib/engine/watchlist";
import { engineErrorResponse } from "@/lib/engine/route-helpers";

export async function DELETE(_req: Request, { params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await params;
  try {
    removeFromWatchlist(decodeURIComponent(symbol));
    return ok(listWatchlist());
  } catch (err) {
    return engineErrorResponse(err);
  }
}
