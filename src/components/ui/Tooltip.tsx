"use client";

import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/format";

export type TooltipPlacement = "top" | "bottom";

export interface TooltipProps {
  /** The bubble contents. Rich content is fine — it is not read as a title. */
  content: ReactNode;
  /** Single element that owns the hover and focus. */
  children: ReactElement<Record<string, unknown>>;
  placement?: TooltipPlacement;
  /** Widen for definitions; the default suits a short phrase. */
  width?: "sm" | "md";
  delayMs?: number;
  className?: string;
}

/**
 * Hover-and-focus tooltip rendered in a portal, so a table cell with
 * `overflow: hidden` cannot clip it. Escape dismisses; the trigger is wired to
 * the bubble with `aria-describedby`.
 */
export function Tooltip({
  content,
  children,
  placement = "top",
  width = "sm",
  delayMs = 120,
  className,
}: TooltipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const triggerRef = useRef<HTMLElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  useEffect(() => setMounted(true), []);

  const show = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(true), delayMs);
  }, [delayMs]);

  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", hide, true);
    };
  }, [open, hide]);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !bubbleRef.current) return;
    const anchor = triggerRef.current.getBoundingClientRect();
    const bubble = bubbleRef.current.getBoundingClientRect();
    const gap = 8;
    // Flip below when there is no room above, and keep the bubble on screen.
    const wantsTop = placement === "top";
    const fitsAbove = anchor.top - bubble.height - gap > 8;
    const top = wantsTop && fitsAbove ? anchor.top - bubble.height - gap : anchor.bottom + gap;
    const rawLeft = anchor.left + anchor.width / 2 - bubble.width / 2;
    const left = Math.min(
      Math.max(8, rawLeft),
      Math.max(8, window.innerWidth - bubble.width - 8),
    );
    setPos({ top, left });
  }, [open, placement, content]);

  if (!isValidElement(children)) return children;

  const trigger = cloneElement(children, {
    ref: (node: HTMLElement | null) => {
      triggerRef.current = node;
      const forwarded = (children as unknown as { ref?: unknown }).ref;
      if (typeof forwarded === "function") forwarded(node);
      else if (forwarded && typeof forwarded === "object") {
        (forwarded as { current: HTMLElement | null }).current = node;
      }
    },
    onMouseEnter: show,
    onMouseLeave: hide,
    onFocus: show,
    onBlur: hide,
    "aria-describedby": open ? id : undefined,
  });

  return (
    <>
      {trigger}
      {mounted && open
        ? createPortal(
            <div
              ref={bubbleRef}
              id={id}
              role="tooltip"
              style={{ top: pos.top, left: pos.left }}
              className={cn(
                "pointer-events-none fixed z-[70] rounded-md border border-border-strong",
                "bg-surface-raised px-3 py-2 text-xs leading-relaxed text-text shadow-overlay",
                width === "sm" ? "max-w-56" : "max-w-80",
                className,
              )}
            >
              {content}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
