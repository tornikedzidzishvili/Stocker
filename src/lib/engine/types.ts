/**
 * Trading-engine-internal types. `PlaceOrderInput`, `Order`, `Fill`, etc.
 * live in `@/lib/types` (the cross-layer contract); these are shapes the
 * engine/analytics layers pass between themselves and to their routes.
 */

import type { AssetClass, MarketState, OrderSide, OrderStatus, OrderType, TimeInForce } from "@/lib/types";

/** Raw `orders` table row — snake_case, as SQLite hands it back. */
export interface OrderRow {
  id: string;
  symbol: string;
  asset_class: AssetClass;
  side: OrderSide;
  type: OrderType;
  time_in_force: TimeInForce;
  quantity: number;
  limit_price: number | null;
  stop_price: number | null;
  status: OrderStatus;
  filled_quantity: number;
  average_fill_price: number | null;
  fees: number;
  status_reason: string | null;
  note: string | null;
  created_at: number;
  updated_at: number;
}

/** Result of `POST /api/orders/preview` — never persists anything. */
export interface OrderPreview {
  /** Fill price incl. slippage, or the limit/stop price for resting orders. */
  estimatedPrice: number;
  /** Resolved from notional when the caller provided a dollar amount. */
  quantity: number;
  /** Notional incl. fees, signed by side (buy = positive cash out). */
  estimatedCost: number;
  estimatedFees: number;
  cashAfter: number;
  buyingPower: number;
  /** Blocking problems — the Submit button stays disabled while non-empty. */
  errors: string[];
  /** Non-blocking coaching, e.g. "this is 45% of your portfolio in one name". */
  warnings: string[];
  marketState: MarketState;
  /** True when it rests until the next open rather than filling now. */
  willQueue: boolean;
}

/** Outcome of validating a `PlaceOrderInput` against account/market state. */
export interface OrderValidation {
  errors: string[];
  warnings: string[];
  /** Resolved quantity (from notional if that's what was supplied). */
  quantity: number;
  /** Reference price used for validation/estimates — current quote price. */
  referencePrice: number;
  marketState: MarketState;
  /** True when the order must rest rather than fill immediately. */
  willQueue: boolean;
}

/** Result of `POST /api/engine/tick`. */
export interface TickResult {
  filled: import("@/lib/types").Order[];
  expired: import("@/lib/types").Order[];
}
