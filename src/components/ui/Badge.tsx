import type { ReactNode } from "react";
import { cn } from "@/lib/format";
import type { OrderStatus } from "@/lib/types";

export type BadgeTone =
  | "neutral"
  | "accent"
  | "gain"
  | "loss"
  | "warn"
  | "muted";

const TONES: Record<BadgeTone, string> = {
  neutral: "border-border-strong bg-subtle text-text",
  accent: "border-accent/35 bg-accent-quiet text-accent",
  gain: "border-gain/35 bg-gain-quiet text-gain",
  loss: "border-loss/35 bg-loss-quiet text-loss",
  warn: "border-warn/35 bg-warn-quiet text-warn",
  muted: "border-border bg-transparent text-muted",
};

export interface BadgeProps {
  tone?: BadgeTone;
  /** A dot in the tone colour, for status rather than category. */
  dot?: boolean;
  size?: "sm" | "md";
  className?: string;
  children: ReactNode;
}

export function Badge({
  tone = "neutral",
  dot = false,
  size = "md",
  className,
  children,
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium",
        size === "sm" ? "px-1.5 py-px text-2xs" : "px-2 py-0.5 text-xs",
        TONES[tone],
        className,
      )}
    >
      {dot ? <span aria-hidden className="size-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

/**
 * Order status, spelled out. The tone is a second channel, never the only one —
 * the word is always present.
 */
const ORDER_STATUS: Record<OrderStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: "Waiting", tone: "warn" },
  filled: { label: "Filled", tone: "gain" },
  cancelled: { label: "Cancelled", tone: "muted" },
  rejected: { label: "Rejected", tone: "loss" },
  expired: { label: "Expired", tone: "muted" },
};

export function StatusPill({
  status,
  size = "md",
  className,
}: {
  status: OrderStatus;
  size?: "sm" | "md";
  className?: string;
}) {
  const { label, tone } = ORDER_STATUS[status];
  return (
    <Badge tone={tone} dot size={size} className={className}>
      {label}
    </Badge>
  );
}

/** Buy / sell, as a compact side marker for order and trade rows. */
export function SidePill({
  side,
  size = "md",
  className,
}: {
  side: "buy" | "sell";
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <Badge tone={side === "buy" ? "gain" : "loss"} size={size} className={className}>
      {side === "buy" ? "Buy" : "Sell"}
    </Badge>
  );
}

/** Stock vs crypto. Deliberately mute — it is context, not a signal. */
export function AssetPill({
  assetClass,
  className,
}: {
  assetClass: "stock" | "crypto";
  className?: string;
}) {
  return (
    <Badge tone="muted" size="sm" className={className}>
      {assetClass === "crypto" ? "Crypto" : "Stock"}
    </Badge>
  );
}
