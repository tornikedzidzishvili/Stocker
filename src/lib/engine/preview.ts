/**
 * `POST /api/orders/preview` — runs the exact same validation as placing an
 * order, but never writes anything. Adds portfolio-concentration coaching,
 * which placeOrder skips to keep the hot path cheap.
 */

import { getDb } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import type { PlaceOrderInput } from "@/lib/types";
import type { OrderPreview } from "./types";
import { buildOrderContext } from "./validate";
import { buyingPower, getAccountRow } from "./ledger";
import { getLivePositions } from "./positions";
import { roundCents } from "./pricing";

/** Trades concentrating more than this share of the portfolio get a warning. */
const CONCENTRATION_WARNING_THRESHOLD = 30;

export async function previewOrder(input: PlaceOrderInput): Promise<OrderPreview> {
  const db = getDb();
  const settings = getSettings();
  const now = Date.now();
  const context = await buildOrderContext(db, input, settings, now);
  const account = getAccountRow(db);
  const power = buyingPower(account);

  const signedCost =
    input.side === "buy"
      ? roundCents(context.estimatedNotional + context.estimatedFees)
      : -roundCents(context.estimatedNotional - context.estimatedFees);
  const cashAfter = roundCents(account.cash - signedCost);

  const warnings = [...context.warnings];
  if (input.side === "buy" && context.errors.length === 0 && context.quantity > 0) {
    try {
      const positions = await getLivePositions(db);
      const totalEquity = account.cash + positions.reduce((sum, p) => sum + p.marketValue, 0);
      const currentValue = positions.find((p) => p.symbol === input.symbol)?.marketValue ?? 0;
      const projectedValue = currentValue + context.estimatedNotional;
      const projectedEquity = totalEquity - context.estimatedFees;
      const concentration = projectedEquity > 0 ? (projectedValue / projectedEquity) * 100 : 0;
      if (concentration > CONCENTRATION_WARNING_THRESHOLD) {
        warnings.push(
          `This puts ${concentration.toFixed(0)}% of your portfolio in ${input.symbol} — consider diversifying.`,
        );
      }
    } catch {
      // Concentration coaching is best-effort; never block a preview over it.
    }
  }

  return {
    estimatedPrice: context.estimatedPrice,
    quantity: context.quantity,
    estimatedCost: signedCost,
    estimatedFees: context.estimatedFees,
    cashAfter,
    buyingPower: power,
    errors: context.errors,
    warnings,
    marketState: context.marketState,
    willQueue: context.willQueue,
  };
}
