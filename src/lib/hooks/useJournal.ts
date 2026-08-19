"use client";

import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { fetcher, mutator } from "./fetcher";
import { qk } from "./keys";
import type { JournalEntry } from "@/lib/types";

export function useJournal(): UseQueryResult<JournalEntry[]> {
  return useQuery({
    queryKey: qk.journal(),
    queryFn: ({ signal }) => fetcher<JournalEntry[]>("/api/journal", undefined, signal),
    staleTime: 30_000,
  });
}

export interface NewJournalEntry {
  symbol?: string | null;
  title: string;
  body: string;
  tags?: string[];
}

/**
 * The journal mutation routes all return the FULL updated collection, not the
 * single affected entry, so every mutation below is typed `JournalEntry[]`.
 * Typing them as a single entry compiles fine but hands the caller `undefined`
 * for any field it reads off the result.
 */
export function useCreateJournalEntry() {
  const client = useQueryClient();
  return useMutation<JournalEntry[], Error, NewJournalEntry>({
    mutationFn: (entry) => mutator<JournalEntry[]>("/api/journal", "POST", entry),
    onSuccess: (entries) => {
      // The response is already the fresh list, so seed the cache with it and
      // let the invalidate below reconcile anything else that changed.
      client.setQueryData(qk.journal(), entries);
      void client.invalidateQueries({ queryKey: qk.journal() });
    },
  });
}

export interface JournalPatch extends Partial<NewJournalEntry> {
  id: string;
}

export function useUpdateJournalEntry() {
  const client = useQueryClient();
  return useMutation<JournalEntry[], Error, JournalPatch>({
    mutationFn: ({ id, ...patch }) =>
      mutator<JournalEntry[]>(`/api/journal/${encodeURIComponent(id)}`, "PATCH", patch),
    onSuccess: (entries) => {
      client.setQueryData(qk.journal(), entries);
      void client.invalidateQueries({ queryKey: qk.journal() });
    },
  });
}

export function useDeleteJournalEntry() {
  const client = useQueryClient();
  return useMutation<JournalEntry[], Error, string>({
    mutationFn: (id) =>
      mutator<JournalEntry[]>(`/api/journal/${encodeURIComponent(id)}`, "DELETE"),
    onSuccess: (entries) => {
      client.setQueryData(qk.journal(), entries);
      void client.invalidateQueries({ queryKey: qk.journal() });
    },
  });
}
