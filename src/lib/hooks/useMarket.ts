"use client";

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { fetcher } from "./fetcher";
import { qk } from "./keys";
import { usePageVisible } from "./useVisibility";
import type {
  Candle,
  CandleInterval,
  CandleRange,
  Instrument,
  InstrumentProfile,
  MarketState,
  Quote,
} from "@/lib/types";

export interface MarketStatus {
  stock: MarketState;
  nextOpen: number;
  nextClose: number;
}

export interface Movers {
  gainers: Quote[];
  losers: Quote[];
  actives: Quote[];
  crypto: Quote[];
}

const QUOTE_POLL_MS = 15_000;
const STATUS_POLL_MS = 60_000;

/** Session state for the whole app. Everything that polls asks this first. */
export function useMarketStatus(): UseQueryResult<MarketStatus> {
  const visible = usePageVisible();
  return useQuery({
    queryKey: qk.marketStatus(),
    queryFn: ({ signal }) => fetcher<MarketStatus>("/api/market/status", undefined, signal),
    refetchInterval: visible ? STATUS_POLL_MS : false,
    staleTime: 30_000,
  });
}

export interface UseQuotesOptions {
  /** Force polling off, e.g. for a static historical view. */
  live?: boolean;
  enabled?: boolean;
}

/**
 * Quotes for a set of symbols. Polls every 15s, but only while the tab is
 * visible and there is something actually trading — the stock session is open,
 * or the set contains crypto, which never closes.
 */
export function useQuotes(
  symbols: readonly string[],
  options: UseQuotesOptions = {},
): UseQueryResult<Quote[]> {
  const { live = true, enabled = true } = options;
  const visible = usePageVisible();
  const status = useMarketStatus();

  const list = useMemo(() => [...new Set(symbols)].filter(Boolean).sort(), [symbols]);
  const hasCrypto = list.some((s) => s.endsWith("-USD"));
  const stockOpen = status.data?.stock === "open";
  const shouldPoll = live && visible && enabled && list.length > 0 && (stockOpen || hasCrypto);

  return useQuery({
    queryKey: qk.quotes(list),
    queryFn: ({ signal }) =>
      fetcher<Quote[]>("/api/market/quote", { symbols: list.join(",") }, signal),
    enabled: enabled && list.length > 0,
    refetchInterval: shouldPoll ? QUOTE_POLL_MS : false,
    staleTime: 10_000,
    placeholderData: (previous) => previous,
  });
}

/** Convenience wrapper when a view cares about exactly one symbol. */
export function useQuote(
  symbol: string | null | undefined,
  options: UseQuotesOptions = {},
): UseQueryResult<Quote[]> & { quote: Quote | undefined } {
  const result = useQuotes(symbol ? [symbol] : [], options);
  return { ...result, quote: result.data?.[0] };
}

export function useCandles(
  symbol: string | null | undefined,
  range: CandleRange,
  interval?: CandleInterval,
): UseQueryResult<Candle[]> {
  return useQuery({
    queryKey: qk.candles(symbol ?? "", range, interval),
    queryFn: ({ signal }) =>
      fetcher<Candle[]>("/api/market/candles", { symbol, range, interval }, signal),
    enabled: Boolean(symbol),
    staleTime: 60_000,
  });
}

export function useProfile(
  symbol: string | null | undefined,
): UseQueryResult<InstrumentProfile> {
  return useQuery({
    queryKey: qk.profile(symbol ?? ""),
    queryFn: ({ signal }) =>
      fetcher<InstrumentProfile>("/api/market/profile", { symbol }, signal),
    enabled: Boolean(symbol),
    staleTime: 15 * 60_000,
  });
}

export function useMovers(): UseQueryResult<Movers> {
  const visible = usePageVisible();
  return useQuery({
    queryKey: qk.movers(),
    queryFn: ({ signal }) => fetcher<Movers>("/api/market/movers", undefined, signal),
    refetchInterval: visible ? 60_000 : false,
    staleTime: 45_000,
  });
}

/**
 * Symbol search. Debounces internally so a component can pass raw keystrokes;
 * queries shorter than two characters never hit the network.
 */
export function useSearch(query: string, debounceMs = 180): UseQueryResult<Instrument[]> {
  const term = useDebounced(query.trim(), debounceMs);
  return useQuery({
    queryKey: qk.search(term),
    queryFn: ({ signal }) => fetcher<Instrument[]>("/api/market/search", { q: term }, signal),
    enabled: term.length >= 2,
    staleTime: 5 * 60_000,
    placeholderData: (previous) => previous,
  });
}

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return debounced;
}
