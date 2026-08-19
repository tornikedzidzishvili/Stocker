/**
 * Minimal module resolver so test scripts can `import` the app's `.ts`
 * modules directly (Node 24 strips types natively — no build step): maps
 * `@/` to `src/`, and appends `.ts` / `/index.ts` to extensionless
 * specifiers the way tsconfig's bundler resolution does, since Node's ESM
 * loader requires explicit extensions. Registered via
 * `--import ./scripts/lib/alias-loader.mjs`.
 */
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";

const SRC_ROOT = pathToFileURL(`${path.resolve(import.meta.dirname, "..", "..", "src")}/`).href;
const HAS_EXTENSION = /\.[a-zA-Z0-9]+$/;
const RELATIVE = /^\.\.?\//;

async function resolveExtensionless(specifier, context, nextResolve) {
  if (HAS_EXTENSION.test(specifier)) return nextResolve(specifier, context);
  try {
    return await nextResolve(`${specifier}.ts`, context);
  } catch {
    // Directory import, e.g. "./market" -> "market/index.ts".
    return nextResolve(`${specifier}/index.ts`, context);
  }
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    return resolveExtensionless(SRC_ROOT + specifier.slice(2), context, nextResolve);
  }
  if (RELATIVE.test(specifier) && context.parentURL?.startsWith(SRC_ROOT)) {
    return resolveExtensionless(specifier, context, nextResolve);
  }
  return nextResolve(specifier, context);
}

// Self-register so a single `--import` flag is enough.
register(import.meta.url, import.meta.url);
