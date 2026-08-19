"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CandlestickChart,
  GraduationCap,
  LayoutDashboard,
  LineChart,
  PieChart,
  Repeat,
} from "lucide-react";
import { cn } from "@/lib/format";
import { ThemeToggle } from "./ThemeToggle";

export interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  /** One line explaining what the page is for, shown under the wordmark group. */
  blurb: string;
}

/** The whole app, in order of how a session actually goes. */
export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, blurb: "Where you stand today" },
  { href: "/markets", label: "Markets", icon: CandlestickChart, blurb: "Look something up" },
  { href: "/trade", label: "Trade", icon: Repeat, blurb: "Place an order" },
  { href: "/portfolio", label: "Portfolio", icon: PieChart, blurb: "What you own" },
  { href: "/analytics", label: "Analytics", icon: LineChart, blurb: "How you have done" },
  { href: "/journal", label: "Journal", icon: BookOpen, blurb: "Why you traded" },
  { href: "/learn", label: "Learn", icon: GraduationCap, blurb: "What the words mean" },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar({ className }: { className?: string }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main"
      className={cn(
        "flex h-dvh w-56 shrink-0 flex-col border-r border-border bg-surface",
        className,
      )}
    >
      <Link
        href="/"
        className="flex items-center gap-2.5 px-5 py-5 transition-opacity hover:opacity-80"
      >
        {/* A gauge needle at rest — the mark for an instrument, not a rocket. */}
        <svg viewBox="0 0 24 24" aria-hidden className="size-6 shrink-0">
          <circle cx="12" cy="12" r="10" fill="none" stroke="var(--color-border-strong)" strokeWidth="1.5" />
          <path d="M12 12 L18.5 7.5" stroke="var(--color-accent)" strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="12" r="1.75" fill="var(--color-accent)" />
        </svg>
        <span className="text-base font-semibold tracking-tight text-text">Stocker</span>
      </Link>

      <ul className="flex-1 space-y-0.5 px-3">
        {NAV_ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
                  active
                    ? "bg-accent-quiet font-medium text-text"
                    : "text-muted hover:bg-subtle hover:text-text",
                )}
              >
                {/* The active marker is a lit edge, like a selected channel. */}
                <span
                  aria-hidden
                  className={cn(
                    "absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full transition-colors",
                    active ? "bg-accent" : "bg-transparent",
                  )}
                />
                <Icon
                  aria-hidden
                  className={cn("size-4 shrink-0", active ? "text-accent" : "text-faint")}
                />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="space-y-3 border-t border-border px-5 py-4">
        <p className="text-2xs leading-relaxed text-faint">
          Virtual money. Real prices. Nothing here can lose you a cent.
        </p>
        <ThemeToggle />
      </div>
    </nav>
  );
}
