/** Display formatting shared by every view. Import these instead of
 *  hand-rolling `toFixed` calls, so numbers read consistently app-wide. */

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const usdPrecise = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 6,
});

/** `$1,234.56`. Sub-cent values keep more precision so cheap coins stay readable. */
export function formatCurrency(value: number, precise = false): string {
  if (!Number.isFinite(value)) return "--";
  if (precise || (Math.abs(value) > 0 && Math.abs(value) < 1)) return usdPrecise.format(value);
  return usd.format(value);
}

/** `+$12.34` / `-$12.34`, always signed. */
export function formatSignedCurrency(value: number): string {
  if (!Number.isFinite(value)) return "--";
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}${formatCurrency(Math.abs(value))}`;
}

/** `+1.24%` / `-1.24%`, always signed. */
export function formatPercent(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "--";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(digits)}%`;
}

/** Share/coin quantity: whole shares stay integral, crypto keeps decimals. */
export function formatQuantity(value: number): string {
  if (!Number.isFinite(value)) return "--";
  if (Number.isInteger(value)) return value.toLocaleString("en-US");
  return value.toLocaleString("en-US", { maximumFractionDigits: 8 });
}

/** `1.2M`, `3.4B` - for volume and market cap. */
export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return "--";
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(value);
}

export function formatDate(ts: number | string): string {
  const d = typeof ts === "string" ? new Date(ts) : new Date(ts);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** `3h 20m`, `2d 4h` - holding periods. */
export function formatDuration(hours: number): string {
  if (!Number.isFinite(hours) || hours < 0) return "--";
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  if (hours < 24) return `${Math.floor(hours)}h ${Math.round((hours % 1) * 60)}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${Math.round(hours % 24)}h`;
}

/** Tailwind text colour for a gain/loss number. */
export function pnlColor(value: number): string {
  if (value > 0) return "text-gain";
  if (value < 0) return "text-loss";
  return "text-muted";
}
