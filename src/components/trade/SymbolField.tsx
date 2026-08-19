"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { AssetPill, Input } from "@/components/ui";
import { useSearch } from "@/lib/hooks";
import { cn } from "@/lib/format";
import type { Instrument } from "@/lib/types";

export interface SymbolFieldProps {
  value: string;
  onChange: (symbol: string) => void;
  error?: string;
}

/**
 * Symbol entry with live suggestions. The typed text is only committed on
 * selection, Enter or blur — a ticket that changed symbol on every keystroke
 * would fire a preview for "A", "AA", "AAP" and none of them are what was meant.
 */
export function SymbolField({ value, onChange, error }: SymbolFieldProps) {
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The symbol can also change from outside: the URL, or the Ctrl-K palette.
  useEffect(() => setQuery(value), [value]);

  useEffect(() => () => {
    if (blurTimer.current) clearTimeout(blurTimer.current);
  }, []);

  const results = useSearch(open ? query : "");
  const options: Instrument[] = query.trim().length >= 2 ? (results.data ?? []) : [];

  const commit = (symbol: string) => {
    const next = symbol.trim().toUpperCase();
    setQuery(next);
    setOpen(false);
    if (next !== value) onChange(next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && options.length > 0) {
      event.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, options.length - 1));
    } else if (event.key === "ArrowUp" && options.length > 0) {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      commit(options[active]?.symbol ?? query);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <Input
        label="Symbol"
        value={query}
        error={error}
        autoComplete="off"
        spellCheck={false}
        className="num uppercase"
        role="combobox"
        aria-expanded={open && options.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          open && options.length > 0 ? `${listId}-${active}` : undefined
        }
        hint="Stocks are plain, like AAPL. Crypto ends in -USD, like BTC-USD."
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        onBlur={() => {
          // Let a click on an option land before the list disappears.
          blurTimer.current = setTimeout(() => {
            setOpen(false);
            commit(query);
          }, 120);
        }}
      />
      {open && options.length > 0 ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Matching instruments"
          className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-md border border-border-strong bg-surface-raised py-1 shadow-overlay"
        >
          {options.map((instrument, index) => (
            <li
              key={instrument.symbol}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseEnter={() => setActive(index)}
              onMouseDown={(event) => {
                // mousedown beats the input's blur, so the pick always wins.
                event.preventDefault();
                if (blurTimer.current) clearTimeout(blurTimer.current);
                commit(instrument.symbol);
              }}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-3 px-3 py-1.5 text-sm",
                index === active && "bg-subtle",
              )}
            >
              <span className="num font-medium text-text">{instrument.symbol}</span>
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate text-xs text-muted">{instrument.name}</span>
                <AssetPill assetClass={instrument.assetClass} />
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
