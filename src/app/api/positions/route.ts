import { handle } from "@/lib/api";
import { getDb } from "@/lib/db";
import { getLivePositions } from "@/lib/engine/positions";

export async function GET() {
  return handle(() => getLivePositions(getDb()));
}
