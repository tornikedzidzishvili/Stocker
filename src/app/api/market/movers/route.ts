import { handle } from "@/lib/api";
import { getMovers } from "@/lib/market";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(() => getMovers());
}
