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
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { cn } from "@/lib/format";

export type ToastTone = "success" | "error" | "warning" | "info";

export interface ToastOptions {
  /** The headline. Past tense for a completed action: "Order placed". */
  title: string;
  /** Optional detail line — the numbers that confirm what happened. */
  description?: ReactNode;
  tone?: ToastTone;
  /** Milliseconds on screen. Errors stay until dismissed by default. */
  durationMs?: number;
  /** One inline action, e.g. "View order". */
  action?: { label: string; onClick: () => void };
}

interface ToastRecord extends ToastOptions {
  id: string;
}

interface ToastApi {
  /** Show a toast. Returns its id so it can be dismissed early. */
  toast: (options: ToastOptions) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const TONES: Record<ToastTone, { icon: typeof Info; className: string }> = {
  success: { icon: CheckCircle2, className: "text-gain" },
  error: { icon: XCircle, className: "text-loss" },
  warning: { icon: AlertTriangle, className: "text-warn" },
  info: { icon: Info, className: "text-accent" },
};

/** Mount once, inside `Providers`. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const [mounted, setMounted] = useState(false);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    setMounted(true);
    const pending = timers.current;
    return () => {
      for (const timer of pending.values()) clearTimeout(timer);
      pending.clear();
    };
  }, []);

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (options: ToastOptions) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((current) => [...current.slice(-3), { ...options, id }]);
      // An error the trader has not read yet is worse than clutter, so errors
      // wait for a dismissal instead of timing out.
      const duration = options.durationMs ?? (options.tone === "error" ? 0 : 5000);
      if (duration > 0) {
        timers.current.set(id, setTimeout(() => dismiss(id), duration));
      }
      return id;
    },
    [dismiss],
  );

  const api = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {mounted
        ? createPortal(
            <div
              aria-live="polite"
              aria-relevant="additions"
              className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2"
            >
              {toasts.map((item) => {
                const tone = TONES[item.tone ?? "info"];
                const Icon = tone.icon;
                return (
                  <div
                    key={item.id}
                    role={item.tone === "error" ? "alert" : "status"}
                    className={cn(
                      "pointer-events-auto flex items-start gap-3 rounded-lg border border-border-strong",
                      "bg-surface-raised p-3 shadow-overlay",
                      "animate-[toast-in_180ms_var(--ease-out-instrument)]",
                    )}
                  >
                    <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", tone.className)} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-text">{item.title}</p>
                      {item.description ? (
                        <div className="mt-0.5 text-xs leading-relaxed text-muted">
                          {item.description}
                        </div>
                      ) : null}
                      {item.action ? (
                        <button
                          type="button"
                          onClick={() => {
                            item.action?.onClick();
                            dismiss(item.id);
                          }}
                          className="mt-1.5 text-xs font-medium text-accent hover:text-accent-hover"
                        >
                          {item.action.label}
                        </button>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      aria-label="Dismiss"
                      onClick={() => dismiss(item.id)}
                      className="-m-1 rounded-xs p-1 text-faint transition-colors hover:text-text"
                    >
                      <X aria-hidden className="size-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside <ToastProvider>");
  return context;
}
