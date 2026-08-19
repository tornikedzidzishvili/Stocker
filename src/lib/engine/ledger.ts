/**
 * Account cash + the `cash_ledger` audit trail, including the bookkeeping
 * for resting-buy-order cash reservations.
 *
 * Reservations have no dedicated column to remember "how much was reserved
 * for order X" (the schema only has the running `account.reserved_cash`
 * total), so we record each reservation as its own `cash_ledger` row with
 * `kind = 'reserve'` and `reference = orderId`. That row's `amount` is the
 * one source of truth we recompute partial releases against on each fill,
 * and fully unwind on cancel/expiry — see `orders.ts` / `matching.ts`.
 */

import type { DatabaseSync } from "node:sqlite";
import { newId } from "@/lib/db";
import type { Account } from "@/lib/types";
import { roundCents } from "./pricing";

interface AccountRow {
  id: number;
  cash: number;
  reserved_cash: number;
  starting_capital: number;
  base_currency: string;
  created_at: number;
}

export function getAccountRow(db: DatabaseSync): AccountRow {
  const row = db.prepare("SELECT * FROM account WHERE id = 1").get() as AccountRow | undefined;
  if (!row) throw new Error("Account not seeded");
  return row;
}

export function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    cash: row.cash,
    reservedCash: row.reserved_cash,
    startingCapital: row.starting_capital,
    baseCurrency: row.base_currency,
    createdAt: row.created_at,
  };
}

/** Cash actually free to spend on a new order right now. */
export function buyingPower(row: AccountRow): number {
  return roundCents(row.cash - row.reserved_cash);
}

/**
 * Moves real cash (a fill), recording the ledger row that carries the
 * resulting balance. `kind` is 'buy' | 'sell' | 'deposit'; `amount` is
 * signed (negative for buys).
 */
export function moveCash(
  db: DatabaseSync,
  amount: number,
  kind: string,
  reference: string | null,
  description: string,
  now: number,
): number {
  const rounded = roundCents(amount);
  const newBalance = roundCents(getAccountRow(db).cash + rounded);
  db.prepare("UPDATE account SET cash = ? WHERE id = 1").run(newBalance);
  db.prepare(
    `INSERT INTO cash_ledger (id, kind, amount, balance, reference, description, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(newId("led"), kind, rounded, newBalance, reference, description, now);
  return newBalance;
}

/** Earmarks cash for a resting buy order so it can't be double-spent. */
export function reserveCash(
  db: DatabaseSync,
  orderId: string,
  amount: number,
  description: string,
  now: number,
): void {
  const rounded = roundCents(amount);
  if (rounded <= 0) return;
  const row = getAccountRow(db);
  db.prepare("UPDATE account SET reserved_cash = ? WHERE id = 1").run(
    roundCents(row.reserved_cash + rounded),
  );
  db.prepare(
    `INSERT INTO cash_ledger (id, kind, amount, balance, reference, description, created_at)
     VALUES (?, 'reserve', ?, ?, ?, ?, ?)`,
  ).run(newId("led"), rounded, row.cash, orderId, description, now);
}

/** Releases a slice of a reservation (partial fill or full cancel/expiry). */
export function releaseCash(
  db: DatabaseSync,
  orderId: string,
  amount: number,
  description: string,
  now: number,
): void {
  const rounded = roundCents(amount);
  if (rounded <= 0) return;
  const row = getAccountRow(db);
  const next = Math.max(0, roundCents(row.reserved_cash - rounded));
  db.prepare("UPDATE account SET reserved_cash = ? WHERE id = 1").run(next);
  db.prepare(
    `INSERT INTO cash_ledger (id, kind, amount, balance, reference, description, created_at)
     VALUES (?, 'release', ?, ?, ?, ?, ?)`,
  ).run(newId("led"), rounded, row.cash, orderId, description, now);
}

/** The original amount reserved for `orderId` (0 if it never reserved any). */
export function originalReservation(db: DatabaseSync, orderId: string): number {
  const row = db
    .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM cash_ledger WHERE kind = 'reserve' AND reference = ?")
    .get(orderId) as { total: number };
  return row.total;
}

function releasedSoFar(db: DatabaseSync, orderId: string): number {
  const row = db
    .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM cash_ledger WHERE kind = 'release' AND reference = ?")
    .get(orderId) as { total: number };
  return row.total;
}

/**
 * Releases whatever fraction of `orderId`'s reservation corresponds to
 * `filledQuantity`/`totalQuantity` (telescoped against what's already been
 * released, so repeated partial fills never over- or under-release). Pass
 * `filledQuantity === totalQuantity` to release everything remaining.
 */
export function releaseReservationForFill(
  db: DatabaseSync,
  orderId: string,
  filledQuantity: number,
  totalQuantity: number,
  now: number,
): void {
  const original = originalReservation(db, orderId);
  if (original <= 0) return;
  const targetReleased =
    filledQuantity >= totalQuantity ? original : roundCents(original * (filledQuantity / totalQuantity));
  const already = releasedSoFar(db, orderId);
  const delta = roundCents(targetReleased - already);
  if (delta > 0) releaseCash(db, orderId, delta, `Reservation release for order ${orderId}`, now);
}

/** Releases every dollar still reserved for an order (cancel/expire/reject). */
export function releaseRemainingReservation(db: DatabaseSync, orderId: string, now: number): void {
  const original = originalReservation(db, orderId);
  const already = releasedSoFar(db, orderId);
  const remaining = roundCents(original - already);
  if (remaining > 0) releaseCash(db, orderId, remaining, `Reservation released for order ${orderId}`, now);
}

/** Quantity already spoken for by other resting sell orders on this symbol. */
export function pendingSellQuantity(db: DatabaseSync, symbol: string, excludeOrderId?: string): number {
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(quantity - filled_quantity), 0) AS total FROM orders
       WHERE symbol = ? AND side = 'sell' AND status = 'pending' AND id != ?`,
    )
    .get(symbol, excludeOrderId ?? "") as { total: number };
  return row.total;
}
