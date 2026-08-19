"use client";

import { useState } from "react";
import {
  Button,
  ConfirmDialog,
  ErrorState,
  NumberInput,
  Panel,
  Select,
  Skeleton,
  Toggle,
  useToast,
} from "@/components/ui";
import { Define } from "@/components/analytics/Define";
import {
  errorMessage,
  useResetAccount,
  useSettings,
  useUpdateSettings,
} from "@/lib/hooks";
import type { TradingSettings } from "@/lib/types";

const BENCHMARKS = [
  { value: "SPY", label: "SPY - S&P 500" },
  { value: "QQQ", label: "QQQ - Nasdaq 100" },
  { value: "DIA", label: "DIA - Dow Jones" },
  { value: "IWM", label: "IWM - Russell 2000" },
  { value: "VTI", label: "VTI - Total US market" },
] as const;

/**
 * The dials on the simulation itself. They are deliberately here rather than
 * hidden behind a gear icon: what the sandbox charges you and when it lets you
 * trade is part of what the trader is meant to understand.
 */
export function SettingsPanel() {
  const settings = useSettings();
  const update = useUpdateSettings();
  const reset = useResetAccount();
  const { toast } = useToast();
  const [draft, setDraft] = useState<Partial<TradingSettings>>({});
  const [confirmReset, setConfirmReset] = useState(false);

  const saved = settings.data;
  const value = <K extends keyof TradingSettings>(key: K): TradingSettings[K] | undefined =>
    (draft[key] ?? saved?.[key]) as TradingSettings[K] | undefined;

  const dirty =
    saved !== undefined &&
    (Object.keys(draft) as Array<keyof TradingSettings>).some((key) => draft[key] !== saved[key]);

  const set = <K extends keyof TradingSettings>(key: K, next: TradingSettings[K]) =>
    setDraft((current) => ({ ...current, [key]: next }));

  const save = () => {
    update.mutate(draft, {
      onSuccess: () => {
        setDraft({});
        toast({ tone: "success", title: "Settings saved", description: "New orders use these rules." });
      },
      onError: (error) =>
        toast({ tone: "error", title: "Could not save settings", description: errorMessage(error) }),
    });
  };

  if (settings.isError) {
    return (
      <Panel title="Simulation settings">
        <ErrorState
          size="sm"
          message={errorMessage(settings.error)}
          onRetry={() => void settings.refetch()}
        />
      </Panel>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <Panel
        title="Simulation settings"
        description="What this sandbox charges you, and when it lets you trade."
        actions={
          <Button size="sm" disabled={!dirty} loading={update.isPending} onClick={save}>
            Save changes
          </Button>
        }
      >
        {settings.isPending || !saved ? (
          <Skeleton className="h-64 w-full" label="Loading your settings" />
        ) : (
          <div className="space-y-5">
            <Select
              label="Benchmark"
              explain="benchmark"
              hint="The index your analytics measure you against."
              options={BENCHMARKS}
              value={value("benchmarkSymbol") ?? "SPY"}
              onChange={(event) => set("benchmarkSymbol", event.target.value)}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <NumberInput
                label="Stock commission"
                hint="Flat fee per stock trade."
                prefix="$"
                min={0}
                step={0.5}
                precision={2}
                value={value("stockCommission") ?? 0}
                onValueChange={(next) => set("stockCommission", next ?? 0)}
              />
              <NumberInput
                label="Crypto fee"
                hint="Percent of the trade's size."
                suffix="%"
                min={0}
                step={0.05}
                precision={3}
                value={value("cryptoFeePercent") ?? 0}
                onValueChange={(next) => set("cryptoFeePercent", next ?? 0)}
              />
              <NumberInput
                label="Slippage"
                explain="slippage"
                hint="Always works against you."
                suffix="%"
                min={0}
                step={0.01}
                precision={3}
                value={value("slippagePercent") ?? 0}
                onValueChange={(next) => set("slippagePercent", next ?? 0)}
              />
            </div>
            <div className="space-y-3 border-t border-border pt-4">
              <Toggle
                label="Enforce market hours"
                description="On, a stock order placed outside 09:30-16:00 New York waits for the next open. Off, it fills straight away at the last traded price."
                explain="market-hours"
                checked={value("enforceMarketHours") ?? true}
                onCheckedChange={(next) => set("enforceMarketHours", next)}
              />
              <Toggle
                label="Allow fractional shares"
                description="Off by default - sizing a position in whole shares is part of what you are practising."
                explain="fractional-shares"
                checked={value("allowFractionalStocks") ?? false}
                onCheckedChange={(next) => set("allowFractionalStocks", next)}
              />
            </div>
          </div>
        )}
      </Panel>

      <Panel
        title="Start over"
        description="Wipe the account back to its opening balance."
      >
        <p className="text-sm leading-relaxed text-muted">
          Resetting deletes every position, order, fill and closed trade, and puts your
          cash back to the starting balance. Your{" "}
          <Define
            title="Journal entries"
            body="Your written rationale for each trade. Resetting the account clears these too, so export or re-read anything you want to keep first."
          >
            journal entries
          </Define>{" "}
          go with it. There is no undo.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          It is a reasonable thing to do after an experiment that got away from you — the
          money is not real, and a clean equity curve is easier to read than one with a
          crater in it.
        </p>
        <div className="mt-5">
          <Button variant="danger" size="sm" onClick={() => setConfirmReset(true)}>
            Reset account
          </Button>
        </div>
      </Panel>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        destructive
        loading={reset.isPending}
        title="Reset the account?"
        confirmLabel="Reset everything"
        description="Every position, order, trade and journal entry is deleted and your cash returns to the starting balance. This cannot be undone."
        onConfirm={() =>
          reset.mutate(undefined, {
            onSuccess: () => {
              setConfirmReset(false);
              toast({
                tone: "success",
                title: "Account reset",
                description: "You are back to your opening balance with a clean history.",
              });
            },
            onError: (error) =>
              toast({
                tone: "error",
                title: "Could not reset the account",
                description: errorMessage(error),
              }),
          })
        }
      />
    </div>
  );
}
