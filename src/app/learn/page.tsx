"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Page, Section } from "@/components/shell";
import {
  Badge,
  EmptyState,
  Input,
  Panel,
  TERMS,
  TERM_CATEGORIES,
  termsByCategory,
  type Term,
} from "@/components/ui";
import { usePortfolio, useSettings } from "@/lib/hooks";
import { formatCurrency } from "@/lib/format";

export default function LearnPage() {
  const [query, setQuery] = useState("");
  const settings = useSettings();
  const portfolio = usePortfolio();
  const rules = settings.data;
  const startingCapital = portfolio.data?.startingCapital ?? 5000;

  const needle = query.trim().toLowerCase();

  const groups = useMemo(() => {
    return TERM_CATEGORIES.map((category) => ({
      ...category,
      terms: termsByCategory(category.id).filter(([key, term]: [string, Term]) => {
        if (!needle) return true;
        return (
          term.title.toLowerCase().includes(needle) ||
          term.body.toLowerCase().includes(needle) ||
          key.includes(needle)
        );
      }),
    })).filter((group) => group.terms.length > 0);
  }, [needle]);

  const total = Object.keys(TERMS).length;
  const matches = groups.reduce((sum, group) => sum + group.terms.length, 0);

  return (
    <Page
      title="Learn"
      description="Every word Stocker uses, in plain language - plus what this simulation does and does not model."
      toolbar={
        <div className="flex flex-wrap items-end gap-3">
          <Input
            className="w-full sm:w-80"
            size="sm"
            label="Search"
            placeholder="Sharpe, slippage, limit order..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <p className="pb-2 text-xs text-muted">
            {needle ? `${matches} of ${total} terms` : `${total} terms`}
          </p>
        </div>
      }
    >
      {needle ? null : (
        <Section
          title="How this sandbox works"
          description="Stocker uses real prices and fake money. Knowing exactly where the simulation stops is part of reading your own results honestly."
        >
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <Panel title="Your money" description="Virtual, and the only thing that is.">
              <p className="text-sm leading-relaxed text-muted">
                You start with{" "}
                <span className="num text-text">{formatCurrency(startingCapital)}</span> of virtual
                cash. Prices, volumes and company data are real and live; the trades are
                not. Nothing you do here can lose or make actual money, which is precisely
                what makes it a place to be wrong cheaply.
              </p>
            </Panel>

            <Panel title="When your order fills" description="Market hours are enforced, not faked.">
              <p className="text-sm leading-relaxed text-muted">
                US stocks trade 09:30-16:00 New York time on weekdays. An order placed
                outside those hours is accepted and{" "}
                <span className="text-text">waits</span> - it shows as &ldquo;Waiting&rdquo;
                and fills at the next open, at the price then, not the price you saw.
                Crypto trades around the clock and never queues.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Limit and stop orders rest until the market reaches your price. Orders fill
                whenever the Stocker server is running, whether or not a browser tab is
                open. If the server itself was down when a queued market order should have
                filled, it&rsquo;s caught up at that session&rsquo;s opening price the next
                time the server checks - never expired just because nobody was watching.
              </p>
            </Panel>

            <Panel title="What a trade costs you" description="Small, but never zero.">
              <ul className="space-y-2 text-sm leading-relaxed text-muted">
                <li>
                  <span className="text-text">Slippage</span> of{" "}
                  <span className="num text-text">{rules ? rules.slippagePercent : 0.03}%</span>{" "}
                  is applied to every market order, always against you: buys fill a little
                  higher than the quoted price, sells a little lower.
                </li>
                <li>
                  <span className="text-text">Stock commission</span> is{" "}
                  <span className="num text-text">
                    {formatCurrency(rules ? rules.stockCommission : 0)}
                  </span>{" "}
                  per trade.
                </li>
                <li>
                  <span className="text-text">Crypto fees</span> are{" "}
                  <span className="num text-text">
                    {rules ? rules.cryptoFeePercent : 0.1}%
                  </span>{" "}
                  of the trade&apos;s size.
                </li>
              </ul>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                All three are adjustable in{" "}
                <Link href="/portfolio" className="text-accent underline-offset-2 hover:underline">
                  Portfolio - simulation settings
                </Link>
                . Setting them to zero makes your results look better and teaches you less.
              </p>
            </Panel>

            <Panel title="Shares, not slices" description="Whole-share sizing is part of the exercise.">
              <p className="text-sm leading-relaxed text-muted">
                Stocks are bought in whole shares by default, so a $250 stock and $700 of
                cash means two shares, not 2.8. Working out how many shares a position
                should be is a real skill; fractional shares hide it. Crypto is always
                fractional. You can turn fractional stocks on in the portfolio settings.
              </p>
            </Panel>

            <Panel
              title="What is not modelled"
              description="The honest list."
              className="lg:col-span-2"
            >
              <p className="text-sm leading-relaxed text-muted">
                There is no order book, so your order never moves the price and never
                fills partially because nobody was selling. There are no dividends, no
                stock splits, no margin, no short selling, no options and no taxes. Data
                can be delayed by a few minutes, and after-hours prices come from thin
                trading. Treat a great result here as evidence about your process, not a
                prediction about your bank account.
              </p>
            </Panel>
          </div>
        </Section>
      )}

      <Section
        title="Glossary"
        description="Every term in the app. The same definitions appear wherever the word does - hover any dotted underline."
      >
        {groups.length === 0 ? (
          <EmptyState
            size="sm"
            title="No term matches that"
            description="Try a shorter word, or clear the search to browse all of them."
            action={{ label: "Clear search", onClick: () => setQuery("") }}
          />
        ) : (
          <div className="space-y-3">
            {groups.map((group) => (
              <Panel key={group.id} id={group.id} title={group.title} bodyFlush>
                <dl className="divide-y divide-border">
                  {group.terms.map(([key, term]: [string, Term]) => (
                    <div
                      key={key}
                      id={`term-${key}`}
                      className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[13rem_1fr] sm:gap-4 sm:py-3.5"
                    >
                      <dt className="text-sm font-medium text-text">
                        <a
                          href={`#term-${key}`}
                          className="rounded-xs underline-offset-4 hover:underline"
                        >
                          {term.title}
                        </a>
                      </dt>
                      <dd className="text-sm leading-relaxed text-muted">{term.body}</dd>
                    </div>
                  ))}
                </dl>
              </Panel>
            ))}
          </div>
        )}
      </Section>

      <p className="mt-6 text-xs text-muted">
        Missing a word? Anything Stocker shows you should be explainable here.{" "}
        <Badge tone="muted" size="sm">
          {total} terms across {TERM_CATEGORIES.length} categories
        </Badge>
      </p>
    </Page>
  );
}
