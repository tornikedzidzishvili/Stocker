"use client";

import { useId, type ReactNode } from "react";
import { cn } from "@/lib/format";
import { Explain } from "./Explain";

export interface ToggleProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: ReactNode;
  /** Muted line under the label explaining the consequence of switching. */
  description?: ReactNode;
  explain?: string;
  disabled?: boolean;
  /** Required when there is no visible label. */
  ariaLabel?: string;
  className?: string;
}

/** A switch. Reads as on/off at a glance; the accent fill is the "on" signal. */
export function Toggle({
  checked,
  onCheckedChange,
  label,
  description,
  explain,
  disabled = false,
  ariaLabel,
  className,
}: ToggleProps) {
  const id = useId();

  const control = (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={label ? undefined : ariaLabel}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150",
        checked
          ? "border-accent bg-accent"
          : "border-border-strong bg-surface-sunken hover:border-muted",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-3.5 rounded-full transition-transform duration-150",
          checked ? "translate-x-[18px] bg-accent-ink" : "translate-x-[3px] bg-muted",
        )}
      />
    </button>
  );

  if (!label) return <span className={className}>{control}</span>;

  return (
    <div className={cn("flex items-start justify-between gap-4", className)}>
      <div className="min-w-0">
        <label htmlFor={id} className="cursor-pointer text-sm font-medium text-text">
          {explain ? <Explain term={explain}>{label}</Explain> : label}
        </label>
        {description ? <p className="mt-0.5 text-xs text-muted">{description}</p> : null}
      </div>
      {control}
    </div>
  );
}
