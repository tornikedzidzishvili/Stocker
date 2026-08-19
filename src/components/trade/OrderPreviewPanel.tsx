"use client";

import type { ReactNode } from "react";
import { AlertTriangle, Clock, Info, XCircle } from "lucide-react";
import { ErrorState, Panel, Skeleton, Stat, StatGrid } from "@/components/ui";
import type { OrderPreview } from "@/lib/hooks";
import { formatCurrency, formatQuantity } from "@/lib/format";
import type { OrderSide } from "@/lib/types";

export interface OrderPreviewPanelProps {
  preview: OrderPreview | null;
  side: OrderSide;
  loading: boolean;
  error: string | null;
  /** False while the ticket is too incomplete to price. */
  ready: boolean;
  className?: string;
}

/**
 * What this order will actually do, before it does it. This is the whole point
 * of the app: the numbers below are the difference between clicking buy and
 * knowing what buying costs.
 */
export function OrderPreviewPanel({
  preview,
  side,
  loading,
  error,
  ready,
  className,
}: OrderPreviewPanelProps) {
  return (
    <Panel
      className={className}
      title="Order preview"
      description="Estimated from the live price. The real fill can differ by a little."
    >
      {!ready ? (
        <p className="text-sm text-muted">
          Choose a symbol and an amount, and the full cost of the trade appears here.
        </p>
      ) : error ? (
        <ErrorState size="sm" message={error} />
      ) : !preview ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" label="Pricing your order" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : (
        <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
          {preview.errors.length > 0 ? (
            <Callout
              tone="loss"
              icon={<XCircle className="mt-0.5 size-4 shrink-0 text-loss" aria-hidden />}
              title={preview.errors.length === 1 ? "This order cannot be placed" : "This order cannot be placed yet"}
              items={preview.errors}
            />
          ) : null}

          {preview.warnings.length > 0 ? (
            <Callout
              tone="warn"
              icon={<AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />}
              title="Worth thinking about"
              items={preview.warnings}
            />
          ) : null}

          {preview.willQueue && preview.errors.length === 0 ? (
            <Callout
              tone="accent"
              icon={<Clock className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />}
              title="This one will wait"
              items={[
                "The order will be accepted and sit as waiting until the market reaches your price or reopens. That is normal — it has not failed.",
                "The cash figures below assume it fills. Until it does, nothing moves except the cash a resting buy sets aside.",
              ]}
            />
          ) : null}

          <StatGrid columns={2}>
            <Stat
              size="sm"
              label="Estimated fill price"
              explain="fill-price"
              value={formatCurrency(preview.estimatedPrice, true)}
            />
            <Stat size="sm" label="Quantity" value={formatQuantity(preview.quantity)} />
            <Stat
              size="sm"
              label={side === "buy" ? "Estimated cost" : "Estimated proceeds"}
              value={formatCurrency(Math.abs(preview.estimatedCost))}
            />
            <Stat
              size="sm"
              label="Fees"
              value={formatCurrency(preview.estimatedFees, true)}
            />
            <Stat size="sm" label="Cash if this fills" value={formatCurrency(preview.cashAfter)} />
            <Stat
              size="sm"
              label="Buying power now"
              explain="buying-power"
              value={formatCurrency(preview.buyingPower)}
            />
          </StatGrid>

          <p className="mt-4 flex items-start gap-2 text-xs text-muted">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span>
              {side === "buy"
                ? "Cost includes fees and any modelled slippage, so this is the cash that actually leaves your account. "
                : "Proceeds are net of fees, so this is the cash that actually lands in your account. "}
              Buying power is what you can spend right now; it does not include this order.
            </span>
          </p>
        </div>
      )}
    </Panel>
  );
}

const TONES = {
  loss: "border-loss/40 bg-loss-quiet",
  warn: "border-warn/40 bg-warn-quiet",
  accent: "border-accent/40 bg-accent-quiet",
} as const;

function Callout({
  tone,
  icon,
  title,
  items,
}: {
  tone: keyof typeof TONES;
  icon: ReactNode;
  title: string;
  items: readonly string[];
}) {
  return (
    <div
      role={tone === "loss" ? "alert" : "status"}
      className={`mb-4 flex items-start gap-2.5 rounded-md border px-3 py-2.5 ${TONES[tone]}`}
    >
      {icon}
      <div className="min-w-0">
        <p className="text-sm font-medium text-text">{title}</p>
        <ul className="mt-1 space-y-1 text-sm text-muted">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
