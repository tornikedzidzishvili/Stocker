"use client";

import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { fetcher, mutator } from "./fetcher";
import { ACCOUNT_KEYS, qk } from "./keys";
import type { Account, TradingSettings } from "@/lib/types";

export function useSettings(): UseQueryResult<TradingSettings> {
  return useQuery({
    queryKey: qk.settings(),
    queryFn: ({ signal }) => fetcher<TradingSettings>("/api/settings", undefined, signal),
    staleTime: 5 * 60_000,
  });
}

export function useUpdateSettings() {
  const client = useQueryClient();
  return useMutation<TradingSettings, Error, Partial<TradingSettings>>({
    mutationFn: (patch) => mutator<TradingSettings>("/api/settings", "PATCH", patch),
    onSuccess: () => void client.invalidateQueries({ queryKey: qk.settings() }),
  });
}

/** Wipes the account back to starting capital. Always confirm before calling. */
export function useResetAccount() {
  const client = useQueryClient();
  return useMutation<Account, Error, void>({
    mutationFn: () => mutator<Account>("/api/account/reset", "POST", { confirm: true }),
    onSuccess: () => {
      for (const key of ACCOUNT_KEYS) void client.invalidateQueries({ queryKey: key });
      void client.invalidateQueries({ queryKey: qk.journal() });
    },
  });
}
