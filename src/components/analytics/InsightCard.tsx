"use client";

import { AlertTriangle, Lightbulb, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/format";
import type { Insight, InsightTone } from "@/lib/types";

/**
 * The tone is carried by a word and an icon as well as a colour — the same
 * rule the rest of the app follows for direction. "Warning" here means "worth
 * a look", not "you broke something".
 */
const TONE: Record<
  InsightTone,
  { word: string; rule: string; icon: typeof AlertTriangle; ink: string; badge: "gain" | "warn" | "accent" }
> = {
  positive: { word: "Going well", rule: "bg-gain", icon: Sparkles, ink: "text-gain", badge: "gain" },
  warning: { word: "Worth watching", rule: "bg-warn", icon: AlertTriangle, ink: "text-warn", badge: "warn" },
  neutral: { word: "Worth knowing", rule: "bg-accent", icon: Lightbulb, ink: "text-accent", badge: "accent" },
};

export function InsightCard({ insight, className }: { insight: Insight; className?: string }) {
  const tone = TONE[insight.tone];
  const Icon = tone.icon;

  return (
    <article
      className={cn(
        "relative overflow-hidden rounded-lg border border-border bg-surface p-4 pl-5 seam",
        className,
      )}
    >
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-[3px]", tone.rule)} />
      <div className="flex items-center gap-1.5">
        <Icon aria-hidden className={cn("size-3.5 shrink-0", tone.ink)} />
        <span className={cn("label", tone.ink)}>{tone.word}</span>
      </div>
      <h3 className="mt-2 text-sm font-semibold leading-snug text-text">{insight.title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{insight.body}</p>
      {insight.metric ? (
        <div className="mt-3">
          <Badge tone={tone.badge} size="sm" className="num">
            {insight.metric}
          </Badge>
        </div>
      ) : null}
    </article>
  );
}
