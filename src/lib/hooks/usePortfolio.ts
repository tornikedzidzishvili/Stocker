"use client";

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { fetcher } from "./fetcher";
import { qk } from "./keys";
import { usePageVisible } from "./useVisibility";
import { useMarketStatus } from "./useMarket";
import type {
  AnalyticsResponse,
  PortfolioSummary,
  Position,
  Trade,
} from "@/lib/types";

/**
 * Account totals for the persistent strip. Refreshes on the same cadence as
 * quotes while the market is open, because equity moves with the marks.
 */
export function usePortfolio(): UseQueryResult<PortfolioSummary> {
  const visible = usePageVisible();
  const status = useMarketStatus();
  const live = visible && status.data?.stock === "open";

  return useQuery({
    queryKey: qk.portfolio(),
    queryFn: ({ signal }) => fetcher<PortfolioSummary>("/api/portfolio", undefined, signal),
    refetchInterval: live ? 20_000 : false,
    staleTime: 10_000,
    placeholderData: (previous) => previous,
  });
}

export function usePositions(): UseQueryResult<Position[]> {
  const visible = usePageVisible();
  const status = useMarketStatus();
  const live = visible && status.data?.stock === "open";

  return useQuery({
    queryKey: qk.positions(),
    queryFn: ({ signal }) => fetcher<Position[]>("/api/positions", undefined, signal),
    refetchInterval: live ? 20_000 : false,
    staleTime: 10_000,
    placeholderData: (previous) => previous,
  });
}

export function useTrades(limit?: number): UseQueryResult<Trade[]> {
  return useQuery({
    queryKey: qk.trades(limit),
    queryFn: ({ signal }) => fetcher<Trade[]>("/api/trades", { limit }, signal),
    staleTime: 30_000,
  });
}

export function useAnalytics(benchmark?: string): UseQueryResult<AnalyticsResponse> {
  return useQuery({
    queryKey: qk.analytics(benchmark),
    queryFn: ({ signal }) =>
      fetcher<AnalyticsResponse>("/api/analytics", { benchmark }, signal),
    staleTime: 60_000,
  });
}
