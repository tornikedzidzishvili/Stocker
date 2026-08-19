import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, handle } from "@/lib/api";
import { getSettings, updateSettings } from "@/lib/settings";

const patchSchema = z
  .object({
    stockCommission: z.number().min(0),
    cryptoFeePercent: z.number().min(0),
    slippagePercent: z.number().min(0),
    enforceMarketHours: z.boolean(),
    allowFractionalStocks: z.boolean(),
    benchmarkSymbol: z.string().trim().min(1).max(20),
  })
  .partial();

export async function GET() {
  return handle(async () => getSettings());
}

export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid settings update", 400);
  return handle(async () => updateSettings(parsed.data));
}
