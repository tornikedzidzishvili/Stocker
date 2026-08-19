import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, handle } from "@/lib/api";
import { resetAccount } from "@/lib/engine/account";

const resetSchema = z.object({ confirm: z.literal(true) });

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = resetSchema.safeParse(body);
  if (!parsed.success) return fail('Reset requires { "confirm": true }', 400);
  return handle(async () => resetAccount());
}
