/**
 * Thrown for business-rule rejections (bad cash, oversell, bad price, ...).
 * Routes map this to a 400; anything else falls through to a 500.
 *
 * Deliberately has NO dependency on `@/lib/api` / `next/server` — this is
 * pure engine logic that `orders.ts`/`watchlist.ts`/`journal.ts` throw from,
 * and `next/server` only resolves inside Next's own runtime. Keeping this
 * file framework-free is what lets test scripts `import` the engine
 * directly under plain `node` (see `scripts/lib/alias-loader.mjs` and
 * `scripts/test-engine.mjs`'s isolated mode) without a running server. The
 * Next-specific translation to an HTTP response lives in `route-helpers.ts`,
 * imported only by route handlers.
 */
export class ValidationError extends Error {}
