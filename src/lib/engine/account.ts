/** `POST /api/account/reset` — wipes trading history back to a fresh account. */

import { getDb, newId, transaction, STARTING_CAPITAL } from "@/lib/db";
import type { Account } from "@/lib/types";
import { toAccount, getAccountRow } from "./ledger";

/**
 * Clears everything the engine wrote (orders, fills, positions, trades,
 * ledger, equity history) and reseeds the starting balance. Watchlist and
 * settings are left alone entirely — those aren't trading state.
 *
 * The journal is split: entries auto-created from an order (`order_id` set,
 * see `placeOrder`'s note-to-journal-entry step) describe a specific trade
 * that no longer exists anywhere else in the app once orders/trades are
 * wiped, so keeping them is actively misleading — delete those. Entries the
 * trader wrote by hand (`order_id` null) are their own thinking, not
 * trading state a reset should touch, however aggressively "clean slate"
 * is interpreted — silently destroying someone's notes is worse than a
 * stale row, so those survive.
 */
export function resetAccount(): Account {
  const now = Date.now();
  return transaction((db) => {
    db.exec("DELETE FROM fills");
    db.exec("DELETE FROM orders");
    db.exec("DELETE FROM positions");
    db.exec("DELETE FROM trades");
    db.exec("DELETE FROM cash_ledger");
    db.exec("DELETE FROM equity_snapshots");
    db.exec("DELETE FROM journal WHERE order_id IS NOT NULL");

    db.prepare("UPDATE account SET cash = ?, reserved_cash = 0, starting_capital = ?, created_at = ? WHERE id = 1").run(
      STARTING_CAPITAL,
      STARTING_CAPITAL,
      now,
    );
    db.prepare(
      `INSERT INTO cash_ledger (id, kind, amount, balance, description, created_at)
       VALUES (?, 'deposit', ?, ?, 'Opening balance', ?)`,
    ).run(newId("led"), STARTING_CAPITAL, STARTING_CAPITAL, now);

    return toAccount(getAccountRow(db));
  });
}

export function getAccount(): Account {
  return toAccount(getAccountRow(getDb()));
}
