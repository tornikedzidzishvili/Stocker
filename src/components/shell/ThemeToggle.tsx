"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/format";

type Theme = "dark" | "light";
const STORAGE_KEY = "stocker:theme";

/**
 * Dark is the product's default and its better half; this exists for daylight.
 * The choice is applied to `<html data-theme>`, which is the only thing the
 * token layer reads — no component knows a theme exists.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>("dark");

  // Read only — never write from an effect. Writing the default on mount would
  // race the pre-hydration script and overwrite a stored preference, which is
  // exactly what StrictMode's double-mount makes permanent.
  useEffect(() => {
    const stamped = document.documentElement.dataset.theme;
    if (stamped === "light" || stamped === "dark") {
      setTheme(stamped);
      return;
    }
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark") setTheme(stored);
  }, []);

  const next = theme === "dark" ? "light" : "dark";

  const apply = (value: Theme) => {
    setTheme(value);
    document.documentElement.dataset.theme = value;
    try {
      window.localStorage.setItem(STORAGE_KEY, value);
    } catch {
      // Private browsing; the toggle still works for this session.
    }
  };

  return (
    <button
      type="button"
      onClick={() => apply(next)}
      className={cn(
        "flex items-center gap-2 rounded-md px-1.5 py-1 text-xs text-muted",
        "transition-colors hover:bg-subtle hover:text-text",
        className,
      )}
    >
      {theme === "dark" ? (
        <Moon aria-hidden className="size-3.5" />
      ) : (
        <Sun aria-hidden className="size-3.5" />
      )}
      Switch to {next} mode
    </button>
  );
}
