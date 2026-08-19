"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Loader2, Search } from "lucide-react";
import { cn } from "@/lib/format";
import { AssetPill } from "@/components/ui";
import { errorMessage, useSearch } from "@/lib/hooks";
import type { Instrument } from "@/lib/types";

const RECENTS_KEY = "stocker:recent-symbols";
const MAX_RECENTS = 6;

interface SymbolSearchApi {
  open: () => void;
  close: () => void;
  isOpen: boolean;
  /**
   * Replace what happens when a result is chosen, for as long as the calling
   * component is mounted. Pass `null` to fall back to navigating to /trade.
   */
  setSelectHandler: (handler: ((instrument: Instrument) => void) | null) => void;
}

const SymbolSearchContext = createContext<SymbolSearchApi | null>(null);

export function useSymbolSearch(): SymbolSearchApi {
  const context = useContext(SymbolSearchContext);
  if (!context) throw new Error("useSymbolSearch must be used inside <SymbolSearchProvider>");
  return context;
}

/**
 * Override the palette's select behaviour while a page is mounted — a Markets
 * page might want to load a symbol in place rather than navigate away.
 */
export function useSymbolSelect(handler: ((instrument: Instrument) => void) | null): void {
  const { setSelectHandler } = useSymbolSearch();
  useEffect(() => {
    setSelectHandler(handler);
    return () => setSelectHandler(null);
  }, [handler, setSelectHandler]);
}

function readRecents(): Instrument[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Instrument =>
        typeof item === "object" && item !== null && "symbol" in item && "name" in item,
    );
  } catch {
    return [];
  }
}

export function SymbolSearchProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const handlerRef = useRef<((instrument: Instrument) => void) | null>(null);

  const setSelectHandler = useCallback(
    (handler: ((instrument: Instrument) => void) | null) => {
      handlerRef.current = handler;
    },
    [],
  );

  const api = useMemo<SymbolSearchApi>(
    () => ({
      isOpen,
      open: () => setIsOpen(true),
      close: () => setIsOpen(false),
      setSelectHandler,
    }),
    [isOpen, setSelectHandler],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setIsOpen((current) => !current);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <SymbolSearchContext.Provider value={api}>
      {children}
      <SymbolSearchDialog
        open={isOpen}
        onClose={() => setIsOpen(false)}
        handlerRef={handlerRef}
      />
    </SymbolSearchContext.Provider>
  );
}

/** The button in the account strip. Shows the shortcut so it gets learned. */
export function SymbolSearchTrigger({ className }: { className?: string }) {
  const { open } = useSymbolSearch();
  const [isMac, setIsMac] = useState(false);

  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent));
  }, []);

  return (
    <button
      type="button"
      onClick={open}
      aria-label="Search symbols"
      // Collapses to an icon below `sm` and narrows in between, so the account
      // numbers beside it never have to give up width. The shortcut still
      // works at every size; only its reminder is hidden.
      className={cn(
        "group flex h-9 w-9 shrink-0 items-center justify-center gap-2 rounded-md border border-border",
        "bg-surface-sunken text-sm text-faint transition-colors",
        "hover:border-border-strong hover:text-muted",
        "sm:w-44 sm:justify-start sm:px-3 xl:w-56",
        className,
      )}
    >
      <Search aria-hidden className="size-3.5 shrink-0" />
      <span className="hidden flex-1 truncate text-left sm:block">Search symbols</span>
      <kbd className="num hidden shrink-0 rounded-xs border border-border bg-surface px-1.5 py-0.5 text-2xs text-faint xl:inline-block">
        {isMac ? "⌘" : "Ctrl"} K
      </kbd>
    </button>
  );
}

function SymbolSearchDialog({
  open,
  onClose,
  handlerRef,
}: {
  open: boolean;
  onClose: () => void;
  handlerRef: React.RefObject<((instrument: Instrument) => void) | null>;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [recents, setRecents] = useState<Instrument[]>([]);
  const [mounted, setMounted] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const { data, isFetching, isError, error } = useSearch(query);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    setRecents(readRecents());
    setActive(0);
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(id);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => setActive(0), [query]);

  const results = query.trim().length >= 2 ? (data ?? []) : recents;

  const select = useCallback(
    (instrument: Instrument) => {
      const next = [
        instrument,
        ...readRecents().filter((item) => item.symbol !== instrument.symbol),
      ].slice(0, MAX_RECENTS);
      try {
        window.localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
      } catch {
        // A full or blocked localStorage is not worth interrupting a trade for.
      }
      onClose();
      setQuery("");
      if (handlerRef.current) handlerRef.current(instrument);
      else router.push(`/trade?symbol=${encodeURIComponent(instrument.symbol)}`);
    },
    [handlerRef, onClose, router],
  );

  if (!mounted || !open) return null;

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, results.length - 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const chosen = results[active];
      if (chosen) select(chosen);
    }
  };

  const showingRecents = query.trim().length < 2 && recents.length > 0;

  return createPortal(
    <div className="fixed inset-0 z-[65] flex items-start justify-center p-4 pt-[12vh]">
      <div
        aria-hidden
        onClick={onClose}
        className="fixed inset-0 bg-black/70 backdrop-blur-[2px] animate-[overlay-in_140ms_ease-out]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search symbols"
        onKeyDown={onKeyDown}
        className={cn(
          "relative z-10 w-full max-w-xl overflow-hidden rounded-xl border border-border-strong",
          "bg-surface shadow-overlay animate-[panel-in_160ms_var(--ease-out-instrument)]",
        )}
      >
        <div className="flex items-center gap-3 border-b border-border px-4">
          <Search aria-hidden className="size-4 shrink-0 text-faint" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by symbol or company name"
            aria-label="Search by symbol or company name"
            aria-autocomplete="list"
            aria-controls="symbol-search-results"
            aria-activedescendant={results[active] ? `symbol-option-${active}` : undefined}
            role="combobox"
            aria-expanded={results.length > 0}
            autoComplete="off"
            spellCheck={false}
            className="h-12 flex-1 bg-transparent text-base text-text outline-none placeholder:text-faint"
          />
          {isFetching ? (
            <Loader2 aria-hidden className="size-4 shrink-0 animate-spin text-faint" />
          ) : null}
        </div>

        <div id="symbol-search-results" role="listbox" aria-label="Results" className="max-h-80 overflow-y-auto">
          {showingRecents ? (
            <p className="label px-4 pb-1 pt-3">Recent</p>
          ) : null}

          {results.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted">
              {isError
                ? errorMessage(error)
                : query.trim().length < 2
                  ? "Type at least two characters. Try a ticker like AAPL, or a name like Apple."
                  : isFetching
                    ? "Searching…"
                    : `Nothing matches "${query.trim()}".`}
            </p>
          ) : (
            results.map((instrument, index) => (
              <button
                key={instrument.symbol}
                id={`symbol-option-${index}`}
                role="option"
                aria-selected={index === active}
                type="button"
                onClick={() => select(instrument)}
                onMouseEnter={() => setActive(index)}
                className={cn(
                  "flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors",
                  index === active ? "bg-subtle" : "hover:bg-subtle/60",
                )}
              >
                <span className="num w-20 shrink-0 text-sm font-medium text-text">
                  {instrument.symbol}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm text-muted">
                  {instrument.name}
                </span>
                <span className="shrink-0 text-2xs text-faint">{instrument.exchange}</span>
                <AssetPill assetClass={instrument.assetClass} />
              </button>
            ))
          )}
        </div>

        <div className="flex items-center gap-4 border-t border-border px-4 py-2 text-2xs text-faint">
          <span>
            <kbd className="num">↑↓</kbd> move
          </span>
          <span>
            <kbd className="num">Enter</kbd> open
          </span>
          <span>
            <kbd className="num">Esc</kbd> close
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
