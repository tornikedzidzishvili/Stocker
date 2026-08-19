import { ok } from "@/lib/api";
import { getMarketStatus } from "@/lib/market";

export const dynamic = "force-dynamic";

export async function GET() {
  return ok(getMarketStatus());
}
