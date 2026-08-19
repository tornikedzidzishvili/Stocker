import type { CandleInterval, CandleRange } from "@/lib/types";

/**
 * One place that owns every React Query key, so an invalidation after a trade
 * cannot miss a view. Keys are arrays with a stable head, which lets a
 * mutation invalidate a whole family (`["quotes"]`) or one member.
 */
export const qk = {
  marketStatus: () => ["market", "status"] as const,
  quotes: (symbols: readonly string[]) =>
    ["market", "quotes", [...symbols].sort().join(",")] as const,
  candles: (symbol: string, range: CandleRange, interval?: CandleInterval) =>
    ["market", "candles", symbol, range, interval ?? "auto"] as const,
  profile: (symbol: string) => ["market", "profile", symbol] as const,
  movers: () => ["market", "movers"] as const,
  search: (q: string) => ["market", "search", q] as const,

  portfolio: () => ["portfolio"] as const,
  positions: () => ["positions"] as const,
  orders: (status?: string, limit?: number) =>
    ["orders", status ?? "all", limit ?? 0] as const,
  trades: (limit?: number) => ["trades", limit ?? 0] as const,
  analytics: (benchmark?: string) => ["analytics", benchmark ?? "default"] as const,

  watchlist: () => ["watchlist"] as const,
  journal: () => ["journal"] as const,
  settings: () => ["settings"] as const,
} as const;

/**
 * Everything a fill can change. `usePlaceOrder`, `useCancelOrder` and the
 * background engine tick all invalidate exactly this set.
 */
export const ACCOUNT_KEYS: readonly (readonly string[])[] = [
  ["portfolio"],
  ["positions"],
  ["orders"],
  ["trades"],
  ["analytics"],
];
