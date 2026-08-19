import { cn } from "@/lib/format";

export interface SkeletonProps {
  className?: string;
  /** Announce the placeholder to assistive tech. Off for purely decorative rows. */
  label?: string;
}

/** A loading placeholder shaped like the thing it stands in for. */
export function Skeleton({ className, label }: SkeletonProps) {
  return (
    <div
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn(
        "relative overflow-hidden rounded-sm bg-subtle",
        "after:absolute after:inset-0 after:-translate-x-full",
        // The sweep has to work on a dark and a light fill, so it is a token,
        // not a hardcoded white.
        "after:bg-[linear-gradient(90deg,transparent,var(--color-shimmer),transparent)]",
        "after:animate-[shimmer_1.6s_infinite]",
        className,
      )}
    />
  );
}

/** Placeholder rows sized like a table body. */
export function SkeletonRows({ rows = 5, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-2", className)} role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-9 w-full" />
      ))}
    </div>
  );
}

/** Placeholder shaped like a `StatTile`. */
export function SkeletonStat({ className }: { className?: string }) {
  return (
    <div className={cn("rounded-lg border border-border bg-surface p-4", className)}>
      <Skeleton className="h-3 w-20" />
      <Skeleton className="mt-2.5 h-7 w-32" />
      <Skeleton className="mt-2 h-3.5 w-24" />
    </div>
  );
}
