import type { NextRequest } from "next/server";
import { handle } from "@/lib/api";
import { listTrades } from "@/lib/engine/trades";

export async function GET(req: NextRequest) {
  return handle(async () => {
    const limitParam = new URL(req.url).searchParams.get("limit");
    const limit = limitParam ? Number(limitParam) : undefined;
    return listTrades(limit && limit > 0 ? limit : undefined);
  });
}
