"use client";

import type { ReactNode } from "react";
import { HelpCircle } from "lucide-react";
import { cn } from "@/lib/format";
import { Tooltip } from "./Tooltip";
import { getTerm } from "./terms";

export interface ExplainProps {
  /** Key into the glossary in `terms.ts`. */
  term: string;
  /** What to underline. Defaults to the term's own title. */
  children?: ReactNode;
  /** Use the standalone question-mark button instead of underlining text. */
  asIcon?: boolean;
  className?: string;
}

/**
 * The learning affordance. Jargon is annotated in place — a dotted accent
 * underline on the word itself rather than a field of little "i" circles — and
 * the definition appears on hover or keyboard focus.
 *
 * An unknown term renders its children plainly rather than throwing, so adding
 * a word to the copy before adding it to the glossary degrades quietly.
 */
export function Explain({ term, children, asIcon = false, className }: ExplainProps) {
  const entry = getTerm(term);
  const label = children ?? entry?.title ?? term;

  if (!entry) return <>{label}</>;

  const content = (
    <span className="block">
      <span className="mb-1 block text-2xs font-semibold uppercase tracking-[0.08em] text-accent">
        {entry.title}
      </span>
      <span className="block font-normal normal-case tracking-normal text-muted">
        {entry.body}
      </span>
    </span>
  );

  if (asIcon) {
    return (
      <Tooltip content={content} width="md">
        <button
          type="button"
          onClick={(event) => event.preventDefault()}
          aria-label={`What is ${entry.title}?`}
          className={cn(
            "inline-flex size-4 shrink-0 items-center justify-center rounded-full",
            "text-faint transition-colors hover:text-accent",
            className,
          )}
        >
          <HelpCircle aria-hidden className="size-3.5" />
        </button>
      </Tooltip>
    );
  }

  return (
    <Tooltip content={content} width="md">
      <button
        type="button"
        // Explaining a word must never also submit a form or toggle the label
        // it happens to sit inside.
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
