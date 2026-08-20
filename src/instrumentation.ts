/**
 * Starts the background tick worker (`engine/worker.ts`) once when the
 * Next.js server boots — this is what makes orders fill without a browser
 * tab open. See `docs/DESIGN-SYSTEM.md` / the README for the user-facing
 * behavior this backs.
 *
 * Runs in both the Node.js and Edge runtimes per Next's contract; `node:sqlite`
 * (and therefore the whole engine) doesn't exist on Edge, so this is a hard
 * no-op there rather than a crash.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { startWorker } = await import("./lib/engine/worker");
  startWorker();
}
