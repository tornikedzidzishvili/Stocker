"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/lib/hooks";
import { ToastProvider } from "@/components/ui";
import { SymbolSearchProvider } from "@/components/shell";

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Market data is stale almost immediately; the polling hooks decide the
        // real cadence, so the global default only governs refocus behaviour.
        staleTime: 15_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        retry: (failureCount, error) => {
          // A route that does not exist yet, or a rejected order, will not
          // start working on the third attempt.
          if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
            return false;
          }
          return failureCount < 2;
        },
      },
      mutations: { retry: false },
    },
  });
}

export function Providers({ children }: { children: ReactNode }) {
  // One client per browser session, created lazily so it is never shared
  // across requests during SSR.
  const [queryClient] = useState(makeQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <SymbolSearchProvider>{children}</SymbolSearchProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
