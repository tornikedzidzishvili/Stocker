import type { NextRequest } from "next/server";
import { ok, fail, handle } from "@/lib/api";
import type { OrderStatus } from "@/lib/types";
import { listOrders, placeOrder } from "@/lib/engine/orders";
import { placeOrderSchema } from "@/lib/engine/schema";
import { engineErrorResponse } from "@/lib/engine/route-helpers";

export async function GET(req: NextRequest) {
  return handle(async () => {
    const { searchParams } = new URL(req.url);
    // "open" isn't a real OrderStatus (see docs/DESIGN-SYSTEM.md §5,
    // `useOrders`) — it's the UI's name for "still working", which is
    // exactly what "pending" means since that's the only non-terminal
    // status. Alias it here rather than in `listOrders`, which should only
    // ever see real column values.
    const rawStatus = searchParams.get("status");
    const status = (rawStatus === "open" ? "pending" : (rawStatus as OrderStatus | null)) ?? undefined;
    const limitParam = searchParams.get("limit");
    const limit = limitParam ? Number(limitParam) : undefined;
    return listOrders(status, limit && limit > 0 ? limit : undefined);
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = placeOrderSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid order", 400);

  try {
    const result = await placeOrder(parsed.data);
    return ok(result);
  } catch (err) {
    return engineErrorResponse(err);
  }
}
