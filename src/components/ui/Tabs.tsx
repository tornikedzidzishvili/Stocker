"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/format";

export interface TabItem<T extends string = string> {
  value: T;
  label: ReactNode;
  /** Trailing count or badge. */
  meta?: ReactNode;
  disabled?: boolean;
}

export interface TabsProps<T extends string = string> {
  items: readonly TabItem<T>[];
  value: T;
  onValueChange: (value: T) => void;
  /** "underline" for page sections, "segmented" for inline switches. */
  variant?: "underline" | "segmented";
  size?: "sm" | "md";
  ariaLabel: string;
  className?: string;
}

/**
 * Roving-focus tab list. Arrow keys move between tabs, Home/End jump to the
 * ends — the pattern a keyboard user expects from `role="tablist"`.
 */
export function Tabs<T extends string = string>({
  items,
  value,
  onValueChange,
  variant = "underline",
  size = "md",
  ariaLabel,
  className,
}: TabsProps<T>) {
  const baseId = useId();
  const listRef = useRef<HTMLDivElement | null>(null);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();

    const enabled = items.filter((item) => !item.disabled);
    const current = enabled.findIndex((item) => item.value === value);
    let next = current;
    if (event.key === "ArrowRight") next = (current + 1) % enabled.length;
    if (event.key === "ArrowLeft") next = (current - 1 + enabled.length) % enabled.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = enabled.length - 1;

    const target = enabled[next];
    if (!target) return;
    onValueChange(target.value);
    const node = listRef.current?.querySelector<HTMLButtonElement>(
      `[data-tab-value="${target.value}"]`,
    );
    node?.focus();
  };

  const segmented = variant === "segmented";

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
      className={cn(
        segmented
          ? "inline-flex items-center gap-0.5 rounded-md border border-border bg-surface-sunken p-0.5"
          : "flex items-center gap-1 border-b border-border",
        className,
      )}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            id={`${baseId}-${item.value}`}
            data-tab-value={item.value}
            aria-selected={active}
            aria-controls={`${baseId}-${item.value}-panel`}
            tabIndex={active ? 0 : -1}
            disabled={item.disabled}
            onClick={() => onValueChange(item.value)}
            className={cn(
              "inline-flex items-center gap-1.5 font-medium transition-colors duration-150",
              "disabled:cursor-not-allowed disabled:opacity-40",
              size === "sm" ? "text-xs" : "text-sm",
              segmented
                ? cn(
                    "rounded-sm px-2.5",
                    size === "sm" ? "h-6" : "h-7",
                    active
                      ? "bg-surface-raised text-text shadow-raised"
                      : "text-muted hover:text-text",
                  )
                : cn(
                    "-mb-px border-b-2 px-3",
                    size === "sm" ? "h-8" : "h-10",
                    active
                      ? "border-accent text-text"
                      : "border-transparent text-muted hover:text-text",
                  ),
            )}
          >
            {item.label}
            {item.meta ? (
              <span className="num text-2xs text-faint">{item.meta}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** The panel a tab controls. Ties the ARIA relationship together. */
export function TabPanel({
  id,
  value,
  activeValue,
  className,
  children,
}: {
  /** Must be the `useId()` base the `Tabs` instance produced — pass it down. */
  id: string;
  value: string;
  activeValue: string;
  className?: string;
  children: ReactNode;
}) {
  if (value !== activeValue) return null;
  return (
    <div
      role="tabpanel"
      id={`${id}-${value}-panel`}
      aria-labelledby={`${id}-${value}`}
      tabIndex={0}
      className={cn("focus-visible:outline-none", className)}
    >
      {children}
    </div>
  );
}
