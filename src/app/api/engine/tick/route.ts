import { handle } from "@/lib/api";
import { tick } from "@/lib/engine/matching";

export async function POST() {
  return handle(() => tick());
}
