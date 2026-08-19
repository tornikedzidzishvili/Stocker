"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Badge,
  Button,
  Dialog,
  NumberInput,
  Panel,
  Select,
  SidePill,
  Tabs,
  Textarea,
  useToast,
} from "@/components/ui";
import {
  errorMessage,
  useOrderPreview,
  usePlaceOrder,
  usePositions,
  useQuote,
  useSettings,
  type OrderPreview,
} from "@/lib/hooks";
import { formatCurrency, formatQuantity } from "@/lib/format";
import type { OrderSide, OrderType, PlaceOrderInput, TimeInForce } from "@/lib/types";
import { OrderPreviewPanel } from "./OrderPreviewPanel";
import { SymbolField } from "./SymbolField";
import {
  ORDER_TYPE_LABELS,
  ORDER_TYPE_TERMS,
  isCryptoSymbol,
  needsLimitPrice,
  needsStopPrice,
} from "./helpers";

const PREVIEW_DEBOUNCE_MS = 350;

const TYPE_OPTIONS = (Object.keys(ORDER_TYPE_LABELS) as OrderType[]).map((value) => ({
  value,
  label: ORDER_TYPE_LABELS[value],
}));

const TIF_OPTIONS: ReadonlyArray<{ value: TimeInForce; label: string }> = [
  { value: "day", label: "Day — expires at the close" },
  { value: "gtc", label: "Good till cancelled" },
];

export interface OrderTicketProps {
  symbol: string;
  onSymbolChange: (symbol: string) => void;
  side: OrderSide;
  onSideChange: (side: OrderSide) => void;
}

/** The order ticket. Everything the trader decides before money moves. */
export function OrderTicket({ symbol, onSymbolChange, side, onSideChange }: OrderTicketProps) {
  const [type, setType] = useState<OrderType>("market");
  const [amountMode, setAmountMode] = useState<"quantity" | "notional">("quantity");
  const [quantity, setQuantity] = useState<number | null>(null);
  const [notional, setNotional] = useState<number | null>(null);
  const [limitPrice, setLimitPrice] = useState<number | null>(null);
  const [stopPrice, setStopPrice] = useState<number | null>(null);
  const [timeInForce, setTimeInForce] = useState<TimeInForce>("day");
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);

  const { toast } = useToast();
  const settings = useSettings();
  const positions = usePositions();
  const { quote } = useQuote(symbol || null);
  const placeOrder = usePlaceOrder();

  const crypto = isCryptoSymbol(symbol);
  const fractional = crypto || (settings.data?.allowFractionalStocks ?? false);
  const step = fractional ? 0.0001 : 1;
  const precision = fractional ? 8 : 0;

  const held = positions.data?.find((p) => p.symbol === symbol)?.quantity ?? 0;

  // Dollar entry resolves to a quantity server-side, and the engine only does
  // that for buys — a sell has to name the units it is giving up.
  const dollarEntry = side === "buy" && amountMode === "notional";
  useEffect(() => {
    if (side === "sell" && amountMode === "notional") setAmountMode("quantity");
  }, [side, amountMode]);

  // Resting orders need a price to rest at, so switching to one seeds the
  // field from the last trade. Seeding once per type change is deliberate:
  // re-seeding on every quote poll would make the field impossible to clear.
  const seededFor = useRef<OrderType | null>(null);
  useEffect(() => {
    if (!quote || seededFor.current === type) return;
    seededFor.current = type;
    if (needsLimitPrice(type)) setLimitPrice((current) => current ?? round(quote.price));
    if (needsStopPrice(type)) setStopPrice((current) => current ?? round(quote.price));
  }, [type, quote]);

  const input: PlaceOrderInput = useMemo(
    () => ({
      symbol,
      side,
      type,
      quantity: dollarEntry ? undefined : quantity ?? undefined,
      notional: dollarEntry ? notional ?? undefined : undefined,
      limitPrice: needsLimitPrice(type) ? limitPrice ?? undefined : undefined,
      stopPrice: needsStopPrice(type) ? stopPrice ?? undefined : undefined,
      timeInForce,
      note: note.trim() || undefined,
    }),
    [symbol, side, type, dollarEntry, quantity, notional, limitPrice, stopPrice, timeInForce, note],
  );

  const amount = dollarEntry ? notional : quantity;
  const ready = symbol.trim().length > 0 && amount !== null && amount > 0;

  const { preview, previewError, previewing } = useLivePreview(input, ready);

  const blocked = !preview || preview.errors.length > 0;
  const canSubmit = ready && !blocked && !placeOrder.isPending;

  const submit = () => {
    placeOrder.mutate(input, {
      onSuccess: ({ order }) => {
        setConfirming(false);
        setQuantity(null);
        setNotional(null);
        setNote("");
        if (order.status === "rejected") {
          toast({
            tone: "error",
            title: "Order rejected",
            description: order.statusReason ?? "The engine turned this order down.",
          });
          return;
        }
        if (order.status === "pending") {
          toast({
            tone: "warning",
            title: "Order queued",
            description: `${order.side === "buy" ? "Buy" : "Sell"} ${formatQuantity(order.quantity)} ${order.symbol} is waiting. It fills when the market reaches your price or reopens.`,
          });
          return;
        }
        toast({
          tone: "success",
          title: "Order filled",
          description: `${order.side === "buy" ? "Bought" : "Sold"} ${formatQuantity(order.filledQuantity)} ${order.symbol} at ${formatCurrency(order.averageFillPrice ?? 0, true)}.`,
        });
      },
      onError: (error) => {
        setConfirming(false);
        toast({ tone: "error", title: "Order not placed", description: errorMessage(error) });
      },
    });
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start">
      <Panel
        title="Order ticket"
        description="Decide the what, the how much, and the why — in that order."
      >
        <div className="space-y-4">
          <SymbolField value={symbol} onChange={onSymbolChange} />

          <div>
            <p className="label mb-1.5">Side</p>
            <Tabs<OrderSide>
              ariaLabel="Order side"
              variant="segmented"
              items={[
                { value: "buy", label: "Buy" },
                { value: "sell", label: "Sell", meta: held > 0 ? formatQuantity(held) : undefined },
              ]}
              value={side}
              onValueChange={onSideChange}
            />
            {side === "sell" ? (
              <p className="mt-1.5 text-xs text-muted">
                {held > 0 ? (
                  <>
                    You hold <span className="num">{formatQuantity(held)}</span> {symbol}.{" "}
                    <button
                      type="button"
                      className="text-accent hover:underline"
                      onClick={() => {
                        setAmountMode("quantity");
                        // Floor, never round: a rounded-up quantity is an
                        // oversell the engine would reject.
                        setQuantity(floorTo(held, precision));
                      }}
                    >
                      Sell all
                    </button>
                  </>
                ) : (
                  <>You do not hold {symbol || "this"}, so there is nothing to sell yet.</>
                )}
              </p>
            ) : null}
          </div>

          <Select
            label="Order type"
            explain={ORDER_TYPE_TERMS[type]}
            options={TYPE_OPTIONS}
            value={type}
            onChange={(event) => setType(event.target.value as OrderType)}
            hint={TYPE_HINTS[type]}
          />

          {side === "buy" ? (
            <Tabs<"quantity" | "notional">
              ariaLabel="How to size the order"
              variant="segmented"
              size="sm"
              items={[
                { value: "quantity", label: fractional ? "By units" : "By shares" },
                { value: "notional", label: "By dollars" },
              ]}
              value={amountMode}
              onValueChange={setAmountMode}
            />
          ) : null}

          {dollarEntry ? (
            <NumberInput
              label="Amount to spend"
              explain="notional"
              value={notional}
              onValueChange={setNotional}
              min={0}
              step={1}
              precision={2}
              prefix="$"
              hint="The engine converts this to a quantity at the fill price."
            />
          ) : (
            <NumberInput
              label="Quantity"
              value={quantity}
              onValueChange={setQuantity}
              min={0}
              step={step}
              precision={precision}
              suffix={crypto ? "units" : "shares"}
              hint={
                fractional
                  ? "Fractional amounts are allowed here."
                  : "Whole shares only — fractional stock trading is off in settings."
              }
            />
          )}

          {needsLimitPrice(type) ? (
            <NumberInput
              label="Limit price"
              explain="limit-order"
              value={limitPrice}
              onValueChange={setLimitPrice}
              min={0}
              step={0.01}
              precision={2}
              prefix="$"
              hint="The worst price you will accept."
            />
          ) : null}

          {needsStopPrice(type) ? (
            <NumberInput
              label="Stop price"
              explain="stop-order"
              value={stopPrice}
              onValueChange={setStopPrice}
              min={0}
              step={0.01}
              precision={2}
              prefix="$"
              hint="The price that wakes the order up."
            />
          ) : null}

          <Select
            label="Time in force"
            explain="time-in-force"
            options={TIF_OPTIONS}
            value={timeInForce}
            onChange={(event) => setTimeInForce(event.target.value as TimeInForce)}
            hint={crypto ? "Crypto never closes, so a day order runs to midnight." : undefined}
          />

          <Textarea
            label="Why are you making this trade?"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={3}
            placeholder="Earnings beat and the price held its 50-day line. Selling if it closes below 300."
            hint="Saved to your journal with the order. Reviewing your reasons later is where the learning happens."
          />

          <Button
            variant={side === "buy" ? "buy" : "sell"}
            size="lg"
            fullWidth
            disabled={!canSubmit}
            onClick={() => setConfirming(true)}
          >
            Review {side === "buy" ? "buy" : "sell"} order
          </Button>
          {!ready ? (
            <p className="text-center text-xs text-muted">
              Enter a symbol and an amount to continue.
            </p>
          ) : blocked && preview ? (
            <p className="text-center text-xs text-loss">
              Fix the problem in the preview before placing this order.
            </p>
          ) : null}
        </div>
      </Panel>

      <OrderPreviewPanel
        className="xl:sticky xl:top-4"
        preview={preview}
        side={side}
        loading={previewing}
        error={previewError}
        ready={ready}
      />

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Place this order?"
        description="Check it over. Paper money still teaches real habits."
        dismissOnBackdrop={false}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Go back
            </Button>
            <Button
              variant={side === "buy" ? "buy" : "sell"}
              loading={placeOrder.isPending}
              disabled={!canSubmit}
              onClick={submit}
            >
              Place order
            </Button>
          </>
        }
      >
        <dl className="space-y-2 text-sm">
          <SummaryRow label="Order">
            <span className="flex items-center gap-2">
              <SidePill side={side} />
              <span className="num font-medium text-text">{symbol}</span>
              <Badge tone="neutral" size="sm">{ORDER_TYPE_LABELS[type]}</Badge>
            </span>
          </SummaryRow>
          <SummaryRow label="Quantity">
            <span className="num">
              {preview ? formatQuantity(preview.quantity) : "--"} {crypto ? "units" : "shares"}
            </span>
          </SummaryRow>
          <SummaryRow label="Estimated price">
            <span className="num">{preview ? formatCurrency(preview.estimatedPrice, true) : "--"}</span>
          </SummaryRow>
          <SummaryRow label={side === "buy" ? "Estimated cost" : "Estimated proceeds"}>
            <span className="num">
              {preview ? formatCurrency(Math.abs(preview.estimatedCost)) : "--"}
            </span>
          </SummaryRow>
          <SummaryRow label="Cash if this fills">
            <span className="num">{preview ? formatCurrency(preview.cashAfter) : "--"}</span>
          </SummaryRow>
          <SummaryRow label="Time in force">
            <span>{timeInForce === "day" ? "Day" : "Good till cancelled"}</span>
          </SummaryRow>
        </dl>
        {preview?.willQueue ? (
          <p className="mt-4 rounded-md border border-accent/40 bg-accent-quiet px-3 py-2 text-sm text-text">
            This order will wait rather than fill now. You will see it under open orders until it
            fills, expires, or you cancel it.
          </p>
        ) : null}
        {preview && preview.warnings.length > 0 ? (
          <ul className="mt-3 space-y-1 rounded-md border border-warn/40 bg-warn-quiet px-3 py-2 text-sm text-text">
            {preview.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        ) : null}
        {note.trim() ? (
          <p className="mt-3 border-l-2 border-border-strong pl-3 text-sm italic text-muted">
            {note.trim()}
          </p>
        ) : (
          <p className="mt-3 text-xs text-warn">
            No reason written down. You can still place it, but a trade with no rationale is one you
            cannot learn from later.
          </p>
        )}
      </Dialog>
    </div>
  );
}

const TYPE_HINTS: Record<OrderType, string> = {
  market: "Fills straight away at whatever the price is. Simple, but you do not control the price.",
  limit: "Only fills at your price or better. It may never fill.",
  stop: "Sleeps until the price hits your trigger, then becomes a market order.",
  stop_limit: "Trigger wakes it up, then it behaves like a limit order.",
};

function SummaryRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border pb-2 last:border-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-text">{children}</dd>
    </div>
  );
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Truncate towards zero at `decimals` places. */
function floorTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.floor(value * factor) / factor;
}

/**
 * Debounced dry-run of the ticket. The preview lives in local state rather than
 * on the mutation because a slow earlier request must never overwrite a newer
 * answer — the sequence guard below is the whole reason for this hook.
 */
function useLivePreview(input: PlaceOrderInput, ready: boolean) {
  const mutation = useOrderPreview();
  const mutateRef = useRef(mutation.mutate);
  mutateRef.current = mutation.mutate;

  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const sequence = useRef(0);

  const key = JSON.stringify(input);

  useEffect(() => {
    if (!ready) {
      sequence.current += 1;
      setPreview(null);
      setPreviewError(null);
      return;
    }
    const id = ++sequence.current;
    const timer = setTimeout(() => {
      mutateRef.current(JSON.parse(key) as PlaceOrderInput, {
        onSuccess: (data) => {
          if (id !== sequence.current) return;
          setPreview(data);
          setPreviewError(null);
        },
        onError: (error) => {
          if (id !== sequence.current) return;
          setPreview(null);
          setPreviewError(errorMessage(error));
        },
      });
    }, PREVIEW_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [key, ready]);

  return { preview, previewError, previewing: mutation.isPending };
}
