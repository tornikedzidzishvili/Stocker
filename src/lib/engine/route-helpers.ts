/**
 * Route-layer glue — depends on `@/lib/api` (and transitively `next/server`),
 * so only `src/app/api/**` route handlers should import this. Pure engine
 * modules throw `ValidationError` from `./errors` (no Next dependency);
 * this is just where that gets translated into an HTTP response.
 */
import { fail } from "@/lib/api";
import { ValidationError } from "./errors";

/** Like `handle()`, but a thrown `ValidationError` becomes a 400 instead of a 500. */
export function engineErrorResponse(err: unknown) {
  if (err instanceof ValidationError) return fail(err.message, 400);
  const message = err instanceof Error ? err.message : "Unexpected error";
  console.error("[engine]", message);
  return fail(message, 500);
}
