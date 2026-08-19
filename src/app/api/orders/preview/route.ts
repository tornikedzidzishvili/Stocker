import type { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { previewOrder } from "@/lib/engine/preview";
import { placeOrderSchema } from "@/lib/engine/schema";
import { engineErrorResponse } from "@/lib/engine/route-helpers";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = placeOrderSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid order", 400);

  try {
    return ok(await previewOrder(parsed.data));
  } catch (err) {
    return engineErrorResponse(err);
  }
}
