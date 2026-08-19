import { cancelOrder } from "@/lib/engine/orders";
import { engineErrorResponse } from "@/lib/engine/route-helpers";
import { ok } from "@/lib/api";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    return ok(cancelOrder(id));
  } catch (err) {
    return engineErrorResponse(err);
  }
}
