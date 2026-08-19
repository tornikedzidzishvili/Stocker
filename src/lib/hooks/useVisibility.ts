"use client";

import { useEffect, useState } from "react";

/**
 * Whether the tab is in the foreground. Polling hooks gate on this so a
 * backgrounded Stocker stops hammering the market APIs — the data is stale the
 * moment the tab is hidden anyway, and React Query refetches on refocus.
 */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const sync = () => setVisible(document.visibilityState === "visible");
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  return visible;
}
