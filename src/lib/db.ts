/**
 * SQLite persistence, built on Node's native `node:sqlite` (Node >= 22).
 * No native compilation, no external database.
 *
 * The connection is a module-level singleton so it survives Next.js hot
 * reloads in dev. Migrations run once on first access.
 */

import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";

const DB_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DB_DIR, "stocker.db");

/** Money the account starts with, in USD. */
export const STARTING_CAPITAL = 5000;

declare global {
  // eslint-disable-next-line no-var
  var __stockerDb: DatabaseSync | undefined;
}

function migrate(db: DatabaseSync) {
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS account (
      id               INTEGER PRIMARY KEY CHECK (id = 1),
      cash             REAL    NOT NULL,
      reserved_cash    REAL    NOT NULL DEFAULT 0,
      starting_capital REAL    NOT NULL,
      base_currency    TEXT    NOT NULL DEFAULT 'USD',
      created_at       INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id                 TEXT    PRIMARY KEY,
      symbol             TEXT    NOT NULL,
      asset_class        TEXT    NOT NULL,
      side               TEXT    NOT NULL,
      type               TEXT    NOT NULL,
      time_in_force      TEXT    NOT NULL DEFAULT 'day',
      quantity           REAL    NOT NULL,
      limit_price        REAL,
      stop_price         REAL,
      status             TEXT    NOT NULL,
      filled_quantity    REAL    NOT NULL DEFAULT 0,
      average_fill_price REAL,
      fees               REAL    NOT NULL DEFAULT 0,
      status_reason      TEXT,
      note               TEXT,
      created_at         INTEGER NOT NULL,
      updated_at         INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_symbol ON orders(symbol);
    CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);

    CREATE TABLE IF NOT EXISTS fills (
      id        TEXT    PRIMARY KEY,
      order_id  TEXT    NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      symbol    TEXT    NOT NULL,
      side      TEXT    NOT NULL,
      quantity  REAL    NOT NULL,
      price     REAL    NOT NULL,
      fees      REAL    NOT NULL DEFAULT 0,
      slippage  REAL    NOT NULL DEFAULT 0,
      filled_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_fills_order ON fills(order_id);
    CREATE INDEX IF NOT EXISTS idx_fills_symbol ON fills(symbol);

    CREATE TABLE IF NOT EXISTS positions (
      symbol       TEXT    PRIMARY KEY,
      name         TEXT    NOT NULL,
      asset_class  TEXT    NOT NULL,
      quantity     REAL    NOT NULL,
      average_cost REAL    NOT NULL,
      opened_at    INTEGER NOT NULL,
      updated_at   INTEGER NOT NULL,
      entry_note   TEXT
    );

    CREATE TABLE IF NOT EXISTS trades (
      id                   TEXT    PRIMARY KEY,
      symbol               TEXT    NOT NULL,
      asset_class          TEXT    NOT NULL,
      quantity             REAL    NOT NULL,
      entry_price          REAL    NOT NULL,
      exit_price           REAL    NOT NULL,
      entry_at             INTEGER NOT NULL,
      exit_at              INTEGER NOT NULL,
      realized_pnl         REAL    NOT NULL,
      realized_pnl_percent REAL    NOT NULL,
      fees                 REAL    NOT NULL DEFAULT 0,
      holding_period_hours REAL    NOT NULL DEFAULT 0,
      entry_note           TEXT,
      exit_note            TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_trades_exit ON trades(exit_at DESC);
    CREATE INDEX IF NOT EXISTS idx_trades_symbol ON trades(symbol);

    CREATE TABLE IF NOT EXISTS cash_ledger (
      id          TEXT    PRIMARY KEY,
      kind        TEXT    NOT NULL,
      amount      REAL    NOT NULL,
      balance     REAL    NOT NULL,
      reference   TEXT,
      description TEXT,
      created_at  INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ledger_created ON cash_ledger(created_at DESC);

    CREATE TABLE IF NOT EXISTS equity_snapshots (
      date            TEXT PRIMARY KEY,
      equity          REAL NOT NULL,
      cash            REAL NOT NULL,
      positions_value REAL NOT NULL,
      invested        REAL NOT NULL,
      created_at      INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS watchlist (
      symbol      TEXT    PRIMARY KEY,
      name        TEXT    NOT NULL,
      asset_class TEXT    NOT NULL,
      note        TEXT,
      sort_order  INTEGER NOT NULL DEFAULT 0,
      added_at    INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS journal (
      id         TEXT    PRIMARY KEY,
      symbol     TEXT,
      order_id   TEXT,
      title      TEXT    NOT NULL,
      body       TEXT    NOT NULL DEFAULT '',
      tags       TEXT    NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_journal_created ON journal(created_at DESC);

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quote_cache (
      symbol     TEXT PRIMARY KEY,
      payload    TEXT NOT NULL,
      fetched_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS instrument_cache (
      symbol      TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      asset_class TEXT NOT NULL,
      exchange    TEXT,
      currency    TEXT,
      sector      TEXT,
      payload     TEXT,
      fetched_at  INTEGER NOT NULL
    );
  `);

  // `entry_note` was added after some installs already had a `positions`
  // table on disk. `CREATE TABLE IF NOT EXISTS` above only helps a brand-new
  // DB — an existing file needs the column added explicitly, and ALTER TABLE
  // ADD COLUMN throws "duplicate column" if run twice, so guard it against
  // the live schema instead of assuming this is the first run.
  ensureColumn(db, "positions", "entry_note", "TEXT");

  seedAccount(db);
}

/** Adds `column` to `table` if it isn't already there. Safe to call on every boot. */
function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string) {
  const existing = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (existing.some((c) => c.name === column)) return;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

/** Creates the single account row with the starting balance if absent. */
function seedAccount(db: DatabaseSync) {
  const row = db.prepare("SELECT id FROM account WHERE id = 1").get();
  if (row) return;

  const now = Date.now();
  db.prepare(
    `INSERT INTO account (id, cash, reserved_cash, starting_capital, base_currency, created_at)
     VALUES (1, ?, 0, ?, 'USD', ?)`,
  ).run(STARTING_CAPITAL, STARTING_CAPITAL, now);

  db.prepare(
    `INSERT INTO cash_ledger (id, kind, amount, balance, description, created_at)
     VALUES (?, 'deposit', ?, ?, 'Opening balance', ?)`,
  ).run(`led_${now}_seed`, STARTING_CAPITAL, STARTING_CAPITAL, now);

  // Seed a starter watchlist so the app is not empty on first run.
  const starters: Array<[string, string, string]> = [
    ["AAPL", "Apple Inc.", "stock"],
    ["MSFT", "Microsoft Corporation", "stock"],
    ["NVDA", "NVIDIA Corporation", "stock"],
    ["SPY", "SPDR S&P 500 ETF Trust", "stock"],
    ["BTC-USD", "Bitcoin", "crypto"],
    ["ETH-USD", "Ethereum", "crypto"],
  ];
  const ins = db.prepare(
    `INSERT OR IGNORE INTO watchlist (symbol, name, asset_class, sort_order, added_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  starters.forEach(([symbol, name, cls], i) => ins.run(symbol, name, cls, i, now));
}

/** Returns the process-wide database handle, migrating on first call. */
export function getDb(): DatabaseSync {
  if (globalThis.__stockerDb) return globalThis.__stockerDb;

  fs.mkdirSync(DB_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  migrate(db);
  globalThis.__stockerDb = db;
  return db;
}

/**
 * Runs `fn` inside a transaction, rolling back on any throw.
 * `node:sqlite` has no transaction helper, so this wraps the pragmas.
 */
export function transaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn(db);
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      /* rollback failure must not mask the original error */
    }
    throw err;
  }
}

/** Short unique id, e.g. `ord_lx8f2k_a91c`. */
export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
