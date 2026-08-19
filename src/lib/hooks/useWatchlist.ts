"use client";

import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { fetcher, mutator } from "./fetcher";
import { qk } from "./keys";
import type { WatchlistItem } from "@/lib/types";

export function useWatchlist(): UseQueryResult<WatchlistItem[]> {
  return useQuery({
    queryKey: qk.watchlist(),
    queryFn: ({ signal }) => fetcher<WatchlistItem[]>("/api/watchlist", undefined, signal),
    staleTime: 60_000,
  });
}

export interface AddToWatchlistInput {
  symbol: string;
  note?: string;
}

export function useAddToWatchlist() {
  const client = useQueryClient();
  return useMutation<WatchlistItem[], Error, AddToWatchlistInput>({
    mutationFn: (input) => mutator<WatchlistItem[]>("/api/watchlist", "POST", input),
    onSuccess: () => void client.invalidateQueries({ queryKey: qk.watchlist() }),
  });
}

export function useRemoveFromWatchlist() {
  const client = useQueryClient();
  return useMutation<WatchlistItem[], Error, string>({
    mutationFn: (symbol) =>
      mutator<WatchlistItem[]>(`/api/watchlist/${encodeURIComponent(symbol)}`, "DELETE"),
    onSuccess: () => void client.invalidateQueries({ queryKey: qk.watchlist() }),
  });
}
