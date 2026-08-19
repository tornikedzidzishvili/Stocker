import { NextResponse } from "next/server";
import type { ApiResponse } from "./types";

/** Wraps a payload in the standard success envelope. */
export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json<ApiResponse<T>>({ ok: true, data }, init);
}

/** Wraps an error in the standard failure envelope. */
export function fail(error: string, status = 400, code?: string) {
  return NextResponse.json<ApiResponse<never>>({ ok: false, error, code }, { status });
}

/**
 * Runs a route handler, converting thrown errors into the failure envelope
 * so a bad upstream response never surfaces as an unhandled 500 page.
 */
export async function handle<T>(fn: () => Promise<T>) {
  try {
    return ok(await fn());
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected error";
    console.error("[api]", message);
    return fail(message, 500);
  }
}
