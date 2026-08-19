import type { NextRequest } from "next/server";
import { handle } from "@/lib/api";
import { buildAnalyticsResponse } from "@/lib/analytics";

export async function GET(req: NextRequest) {
  return handle(() => {
    const benchmark = new URL(req.url).searchParams.get("benchmark") ?? undefined;
    return buildAnalyticsResponse(benchmark);
  });
}
