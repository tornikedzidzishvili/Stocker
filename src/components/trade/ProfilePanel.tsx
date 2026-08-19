"use client";

import type { ReactNode } from "react";
import { ErrorState, Explain, Panel, Skeleton } from "@/components/ui";
import { errorMessage, useProfile } from "@/lib/hooks";
import { formatCompact, formatCurrency, formatQuantity } from "@/lib/format";
import type { InstrumentProfile } from "@/lib/types";
import { isCryptoSymbol } from "./helpers";

/**
 * Fundamentals are best-effort upstream — most fields are absent for crypto and
 * some are absent for stocks. Every one of them renders as a dash rather
 * than vanishing, so the reader can tell "not known" from "not applicable".
 */
export function ProfilePanel({ symbol, className }: { symbol: string; className?: string }) {
  const profile = useProfile(symbol);
  const crypto = isCryptoSymbol(symbol);

  return (
    <Panel
      className={className}
      title="About this instrument"
      description={
        crypto
          ? "Crypto has no earnings or sector, so most company measures do not apply."
          : "Company measures, as reported by the market data provider."
      }
    >
      {profile.isError ? (
        <ErrorState
          size="sm"
          message={errorMessage(profile.error)}
          onRetry={() => void profile.refetch()}
        />
      ) : profile.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-9" label={i === 0 ? "Loading fundamentals" : undefined} />
          ))}
        </div>
      ) : (
        <Facts profile={profile.data} crypto={crypto} />
      )}
    </Panel>
  );
}

function Facts({ profile, crypto }: { profile: InstrumentProfile; crypto: boolean }) {
  const range =
    profile.fiftyTwoWeekLow !== undefined && profile.fiftyTwoWeekHigh !== undefined
      ? `${formatCurrency(profile.fiftyTwoWeekLow)} – ${formatCurrency(profile.fiftyTwoWeekHigh)}`
      : null;

  const rows: Array<{ label: ReactNode; value: string | null }> = crypto
    ? [
        { label: "52-week range", value: range },
        {
          label: "Circulating supply",
          value: profile.circulatingSupply ? formatQuantity(profile.circulatingSupply) : null,
        },
        {
          label: <Explain term="market-cap">Market cap</Explain>,
          value: profile.marketCap ? formatCompact(profile.marketCap) : null,
        },
        {
          label: "Average volume",
          value: profile.averageVolume ? formatCompact(profile.averageVolume) : null,
        },
      ]
    : [
        { label: "Sector", value: profile.sector ?? null },
        { label: "Industry", value: profile.industry ?? null },
        {
          label: <Explain term="market-cap">Market cap</Explain>,
          value: profile.marketCap ? formatCompact(profile.marketCap) : null,
        },
        {
          label: <Explain term="pe-ratio">P/E ratio</Explain>,
          value: profile.peRatio !== undefined ? profile.peRatio.toFixed(2) : null,
        },
        {
          label: <Explain term="eps">EPS</Explain>,
          value: profile.eps !== undefined ? formatCurrency(profile.eps) : null,
        },
        {
          label: <Explain term="dividend-yield">Dividend yield</Explain>,
          value: profile.dividendYield !== undefined ? `${profile.dividendYield.toFixed(2)}%` : null,
        },
        {
          label: <Explain term="beta">Beta</Explain>,
          value: profile.beta !== undefined ? profile.beta.toFixed(2) : null,
        },
        { label: "52-week range", value: range },
        {
          label: "Average volume",
          value: profile.averageVolume ? formatCompact(profile.averageVolume) : null,
        },
        {
          label: "Employees",
          value: profile.employees ? formatQuantity(profile.employees) : null,
        },
      ];

  return (
    <>
      {profile.description ? (
        <p className="mb-4 max-w-3xl text-sm leading-relaxed text-muted">{profile.description}</p>
      ) : null}
      <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((row, index) => (
          <div key={index} className="flex items-baseline justify-between gap-3 border-b border-border pb-2">
            <dt className="text-xs text-muted">{row.label}</dt>
            <dd className={row.value ? "num text-sm text-text" : "num text-sm text-faint"}>
              {row.value ?? "--"}
            </dd>
          </div>
        ))}
      </dl>
      {profile.website ? (
        <a
          className="mt-4 inline-block text-xs text-accent hover:underline"
          href={profile.website}
          target="_blank"
          rel="noreferrer noopener"
        >
          {profile.website}
        </a>
      ) : null}
    </>
  );
}
