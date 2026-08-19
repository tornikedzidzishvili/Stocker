import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { cn } from "@/lib/format";
import { Button } from "./Button";

export interface EmptyStateProps {
  /** What is not here. A statement, not an apology. */
  title: string;
  /** What to do about it, in one sentence. */
  description?: ReactNode;
  icon?: ReactNode;
  /** The action that fills the emptiness. */
  action?: { label: string; onClick: () => void } | ReactNode;
  size?: "sm" | "md";
  className?: string;
}

/** An empty screen is an invitation to act, so it always names the next step. */
export function EmptyState({
  title,
  description,
  icon,
  action,
  size = "md",
  className,
}: EmptyStateProps) {
  const isActionSpec =
    action !== null &&
    typeof action === "object" &&
    "label" in (action as Record<string, unknown>);

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        size === "sm" ? "gap-1.5 px-4 py-8" : "gap-2 px-6 py-14",
        className,
      )}
    >
      {icon ? <div className="mb-1 text-faint">{icon}</div> : null}
      <p className={cn("font-medium text-text", size === "sm" ? "text-sm" : "text-base")}>
        {title}
      </p>
      {description ? (
        <p className="max-w-sm text-sm leading-relaxed text-muted">{description}</p>
      ) : null}
      {action ? (
        <div className="mt-3">
          {isActionSpec ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={(action as { onClick: () => void }).onClick}
            >
              {(action as { label: string }).label}
            </Button>
          ) : (
            (action as ReactNode)
          )}
        </div>
      ) : null}
    </div>
  );
}

export interface ErrorStateProps {
  /** Say what failed, not that we are sorry. */
  title?: string;
  message: string;
  onRetry?: () => void;
  size?: "sm" | "md";
  className?: string;
}

/**
 * The failure counterpart. Pass `errorMessage(error)` from `@/lib/hooks` as the
 * message — it turns a missing endpoint into "not available yet" rather than a
 * bare 404.
 */
export function ErrorState({
  title = "Could not load this",
  message,
  onRetry,
  size = "md",
  className,
}: ErrorStateProps) {
  return (
    <EmptyState
      size={size}
      title={title}
      description={message}
      icon={<AlertTriangle aria-hidden className="size-5 text-warn" />}
      action={onRetry ? { label: "Try again", onClick: onRetry } : undefined}
      className={className}
    />
  );
}
