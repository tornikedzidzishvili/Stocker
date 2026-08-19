#!/usr/bin/env node
/**
 * Wipes the local trading database so the account starts over at $5,000.
 * The schema is recreated lazily by src/lib/db.ts on the next app start.
 *
 * Usage: npm run db:reset [-- --yes]
 */

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";

const dataDir = path.join(process.cwd(), "data");
const targets = ["stocker.db", "stocker.db-wal", "stocker.db-shm"].map((f) => path.join(dataDir, f));
const existing = targets.filter((f) => fs.existsSync(f));

if (existing.length === 0) {
  console.log("No database found — nothing to reset. It will be created on next start.");
  process.exit(0);
}

if (!process.argv.includes("--yes")) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(
    "This deletes ALL trades, orders and history, resetting to $5,000. Type 'reset' to confirm: ",
  );
  rl.close();
  if (answer.trim().toLowerCase() !== "reset") {
    console.log("Aborted — nothing was deleted.");
    process.exit(1);
  }
}

// Keep a timestamped copy; an accidental reset would otherwise destroy the
// only record of how the trader actually performed.
const backupDir = path.join(dataDir, "backups");
fs.mkdirSync(backupDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const backup = path.join(backupDir, `stocker-${stamp}.db`);
fs.copyFileSync(path.join(dataDir, "stocker.db"), backup);

for (const file of existing) fs.rmSync(file, { force: true });

console.log(`Reset complete. Previous database backed up to ${path.relative(process.cwd(), backup)}`);
