import { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { getProfile } from "@/lib/market";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const symbol = req.nextUrl.searchParams.get("symbol");
  if (!symbol) return fail("Missing required query param: symbol", 400);

  try {
    return ok(await getProfile(symbol));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Profile lookup failed";
    console.error("[api/market/profile]", message);
    return fail(message, 404);
  }
}
