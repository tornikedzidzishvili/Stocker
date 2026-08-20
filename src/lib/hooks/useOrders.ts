"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { useEffect } from "react";
import { fetcher, mutator } from "./fetcher";
import { ACCOUNT_KEYS, qk } from "./keys";
import { usePageVisible } from "./useVisibility";
import type { Fill, Order, OrderStatus, PlaceOrderInput } from "@/lib/types";

/**
 * Re-exported from the engine, which owns the authoritative definition. It is a
 * type-only import, so no server code reaches the client bundle.
 */
export type { OrderPreview } from "@/lib/engine/types";
import type { OrderPreview } from "@/lib/engine/types";

export interface PlacedOrder {
  order: Order;
  fills: Fill[];
}

export interface EngineTickResult {
  filled: Order[];
  expired: Order[];
}

const ENGINE_TICK_MS = 20_000;

export function useOrders(
  options: { status?: OrderStatus | "open"; limit?: number } = {},
): UseQueryResult<Order[]> {
  const { status, limit } = options;
  return useQuery({
    queryKey: qk.orders(status, limit),
    queryFn: ({ signal }) => fetcher<Order[]>("/api/orders", { status, limit }, signal),
    staleTime: 10_000,
  });
}

/** Invalidate everything a fill can move: cash, positions, orders, analytics. */
function useAccountInvalidator() {
  const client = useQueryClient();
  return () => {
    for (const key of ACCOUNT_KEYS) {
      void client.invalidateQueries({ queryKey: key });
    }
  };
}

export function usePlaceOrder() {
  const invalidate = useAccountInvalidator();
  const client = useQueryClient();
  return useMutation<PlacedOrder, Error, PlaceOrderInput>({
    mutationFn: (input) => mutator<PlacedOrder>("/api/orders", "POST", input),
    onSuccess: () => {
      invalidate();
      // The rationale on a ticket becomes a journal entry server-side.
      void client.invalidateQueries({ queryKey: qk.journal() });
    },
  });
}

export function useCancelOrder() {
  const invalidate = useAccountInvalidator();
  return useMutation<Order, Error, string>({
    mutationFn: (id) => mutator<Order>(`/api/orders/${encodeURIComponent(id)}`, "DELETE"),
    onSuccess: invalidate,
  });
}

/**
 * Dry-run a ticket. Kept as a mutation rather than a query because the trader
 * edits the form continuously and the caller decides when a preview is worth
 * asking for.
 */
export function useOrderPreview() {
  return useMutation<OrderPreview, Error, PlaceOrderInput>({
    mutationFn: (input) => mutator<OrderPreview>("/api/orders/preview", "POST", input),
  });
}

/**
 * Nudges the matching engine from the browser, so a fill shows up promptly in
 * the tab the trader is watching.
 *
 * This is not what makes orders fill. A background worker
 * (`src/lib/engine/worker.ts`) ticks server-side every ~45s, so resting limit
 * and stop orders fill with no browser open at all. This hook calls the same
 * `tick()` through the same route on a shorter 20s beat purely so the UI does
 * not lag the worker; `tick()` guards against overlapping runs, so the two
 * callers cannot double-fill. Removing this would cost responsiveness, not
 * correctness. Mount it once, in the shell.
 */
export function useEngineHeartbeat(): void {
  const visible = usePageVisible();
  const invalidate = useAccountInvalidator();

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;

    const tick = async () => {
      try {
        const result = await mutator<EngineTickResult>("/api/engine/tick", "POST");
        if (cancelled) return;
        if (result.filled.length > 0 || result.expired.length > 0) invalidate();
      } catch {
        // A tick that fails is not worth surfacing — the next one is 20s away,
        // and every view that matters shows its own error state.
      }
    };

    void tick();
    const id = setInterval(() => void tick(), ENGINE_TICK_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
    // `invalidate` is a fresh closure each render but only closes over the
    // stable query client, so it is safe to leave out of the dependency list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
}
