/** Every client data hook in the app. Import from `@/lib/hooks`. */

export { ApiError, errorMessage, fetcher, mutator, type QueryParams } from "./fetcher";
export { qk, ACCOUNT_KEYS } from "./keys";
export { usePageVisible } from "./useVisibility";

export {
  useCandles,
  useMarketStatus,
  useMovers,
  useProfile,
  useQuote,
  useQuotes,
  useSearch,
  type MarketStatus,
  type Movers,
  type UseQuotesOptions,
} from "./useMarket";

export { useAnalytics, usePortfolio, usePositions, useTrades } from "./usePortfolio";

export {
  useCancelOrder,
  useEngineHeartbeat,
  useOrderPreview,
  useOrders,
  usePlaceOrder,
  type EngineTickResult,
  type OrderPreview,
  type PlacedOrder,
} from "./useOrders";

export {
  useAddToWatchlist,
  useRemoveFromWatchlist,
  useWatchlist,
  type AddToWatchlistInput,
} from "./useWatchlist";

export {
  useCreateJournalEntry,
  useDeleteJournalEntry,
  useJournal,
  useUpdateJournalEntry,
  type JournalPatch,
  type NewJournalEntry,
} from "./useJournal";

export { useResetAccount, useSettings, useUpdateSettings } from "./useSettings";
