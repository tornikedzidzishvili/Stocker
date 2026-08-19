"use client";

import type { ReactNode } from "react";
import { Explain, Tooltip, getTerm } from "@/components/ui";
import { cn } from "@/lib/format";

export interface DefineProps {
  /** Glossary key. When it exists in `terms.ts`, that definition wins. */
  term?: string;
  /** Fallback definition for a metric the glossary does not carry yet. */
  title?: string;
  body?: string;
  children?: ReactNode;
  className?: string;
}

/**
 * Every number on the analytics pages has to be explainable, but the glossary
 * (owned by the design system) does not carry a term for all of them — average
 * win, streaks, fees paid. `Define` delegates to `<Explain>` when the term is
 * seeded and otherwise renders the same dotted-underline affordance from an
 * inline definition, so no metric ever ships unexplained.
 */
export function Define({ term, title, body, children, className }: DefineProps) {
  const seeded = term ? getTerm(term) : undefined;
  if (seeded) {
    return (
      <Explain term={term!} className={className}>
        {children}
      </Explain>
    );
  }

  const label = children ?? title ?? term;
  if (!body || !title) return <>{label}</>;

  return (
    <Tooltip
      width="md"
      content={
        <span className="block">
          <span className="mb-1 block text-2xs font-semibold uppercase tracking-[0.08em] text-accent">
            {title}
          </span>
          <span className="block font-normal normal-case tracking-normal text-muted">
            {body}
          </span>
        </span>
      }
    >
      <button
        type="button"
        onClick={(event) => event.preventDefault()}
        className={cn(
          "cursor-help border-b border-dotted border-accent/60 pb-px text-left",
          "transition-colors hover:border-accent hover:text-text",
          className,
        )}
      >
        {label}
      </button>
    </Tooltip>
  );
}
