"use client";

import type { MouseEvent } from "react";
import { Star } from "lucide-react";
import { IconButton, useToast } from "@/components/ui";
import {
  errorMessage,
  useAddToWatchlist,
  useRemoveFromWatchlist,
  useWatchlist,
} from "@/lib/hooks";
import { cn } from "@/lib/format";

export interface WatchStarProps {
  symbol: string;
  size?: "sm" | "md";
  /** Stop the click reaching a clickable table row. */
  stopPropagation?: boolean;
}

/**
 * One-click watchlist membership. Reads the list rather than taking a boolean
 * so the star is always right no matter which view toggled it.
 */
export function WatchStar({ symbol, size = "sm", stopPropagation = true }: WatchStarProps) {
  const watchlist = useWatchlist();
  const add = useAddToWatchlist();
  const remove = useRemoveFromWatchlist();
  const { toast } = useToast();

  const watched = watchlist.data?.some((item) => item.symbol === symbol) ?? false;
  const busy = add.isPending || remove.isPending;

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (stopPropagation) event.stopPropagation();
    if (watched) {
      remove.mutate(symbol, {
        onError: (error) =>
          toast({ tone: "error", title: "Could not remove it", description: errorMessage(error) }),
      });
      return;
    }
    add.mutate(
      { symbol },
      {
        onSuccess: () => toast({ title: "Added to watchlist", description: symbol }),
        onError: (error) =>
          toast({ tone: "error", title: "Could not add it", description: errorMessage(error) }),
      },
    );
  };

  return (
    <IconButton
      variant="ghost"
      size={size}
      disabled={busy || watchlist.isPending}
      onClick={handleClick}
      label={watched ? `Remove ${symbol} from watchlist` : `Add ${symbol} to watchlist`}
      icon={<Star className={cn("size-3.5", watched && "fill-accent text-accent")} aria-hidden />}
    />
  );
}
