# Stocker design system

Everything the feature pages are built from: tokens, primitives, the app shell, and
the client data layer. If a page needs a colour, a control or an API call, it comes
from here — do not hand-roll one.

**Imports**

```ts
import { Button, Card, Table /* … */ } from "@/components/ui";
import { Page, Section, useSymbolSearch } from "@/components/shell";
import { usePortfolio, usePlaceOrder /* … */ } from "@/lib/hooks";
import { formatCurrency, formatPercent, pnlColor, cn } from "@/lib/format";
```

Live reference: **`/design`** renders every primitive in one page (source:
`src/app/design/page.tsx`). Delete that route once the app is finished.

**Five things that compile but do not work.** Each was hit for real while building
on this system; none of them produces an error anywhere.

| Trap | Fix | Detail |
|---|---|---|
| `<StatTile className={pnlColor(x)}>` renders a P&L figure in neutral ink | use **`valueClassName`** | [§3 Stat](#stat--stat-stattile-statgrid-delta) |
| `sr-only` inside a scrolling box escapes it and makes the **whole page** scroll sideways | give the nearest wrapper `relative` | [§6 Horizontal overflow](#horizontal-overflow) |
| `gap-px bg-border` grids show a bare slab where a half-empty last row is missing cells | per-cell `border-b border-r` + `-mb-px -mr-px` on the container | [§6 Hairline metric grids](#hairline-metric-grids) |
| `surface-raised` used for a hover state is invisible in light mode | use **`subtle`** for hover / quiet fills | [§2 Surfaces](#surfaces-and-ink) |
| `resolveToken()` in a Recharts component forfeits the theme switch for nothing | pass tokens straight to Recharts; resolve **only** for lightweight-charts | [§3 charts.ts](#chartsts--the-chart-colour-contract) |

---

## 1. Direction

The app is a **practice instrument**, not a trading terminal. A matte cool-slate
chassis, hairlines instead of boxes, one periwinkle indicator hue, and readouts set
in mono so a column of prices reads like a gauge. The audience is one person
learning to invest — clarity beats density, and jargon gets explained where it
appears rather than in a glossary nobody opens.

Three rules the whole system hangs on:

1. **Green and red are reserved.** `--color-gain` and `--color-loss` mean "this
   number went up / down" and nothing else, ever. That is why the categorical chart
   palette contains no green and no red.
2. **Every number is a readout.** Mono, tabular figures, right-aligned in tables.
   Never `toFixed()` by hand — use `@/lib/format`.
3. **Direction is never colour alone.** Every signed number carries a `+`/`-` from
   the formatters and an arrow from `<Delta>`; every status carries its word.

---

## 2. Tokens

All tokens live in `src/app/globals.css` inside a Tailwind v4 `@theme` block, so
`--color-surface` is usable as `bg-surface`, `text-surface`, `border-surface`, and
so on. **There is no `tailwind.config.js`.**

Light theme is opt-in via `<html data-theme="light">` (the `ThemeToggle` in the
sidebar). Dark is the default and the priority. Components never branch on theme —
only the token values change.

### Surfaces and ink

| Token | `bg-*` / `text-*` | Dark | Light | Use for |
|---|---|---|---|---|
| `--color-bg` | `bg` | `#0a0e15` | `#f4f6f9` | The page plane |
| `--color-surface` | `surface` | `#111722` | `#ffffff` | Cards, panels, the sidebar |
| `--color-surface-raised` | `surface-raised` | `#18202d` | `#ffffff` | **Elevated above the page**: dialogs, tooltips, toasts, the active segment of a segmented control |
| `--color-surface-sunken` | `surface-sunken` | `#070a10` | `#eef1f5` | **Inset**: input wells, chart wells, segmented-control tracks |
| `--color-subtle` | `subtle` | `#18202d` | `#eef2f7` | **Quiet fill**: hover states, secondary buttons, skeletons |
| `--color-border` | `border` | `#212b3a` | `#dfe3ea` | Hairline dividers (the default border colour) |
| `--color-border-strong` | `border-strong` | `#31405a` | `#c3cad6` | Emphasised edges, dialog and tooltip rings |
| `--color-text` | `text` | `#e6ebf4` | `#101623` | Primary ink |
| `--color-muted` | `muted` | `#8d99ae` | `#5b6577` | Secondary ink, labels, descriptions |
| `--color-faint` | `faint` | `#61708a` | `#7d8798` | Tertiary ink, placeholders, keyboard hints |
| `--color-shimmer` | — | `rgba(255,255,255,.05)` | `rgba(16,22,35,.05)` | The skeleton sweep (used via `var()`) |

> **`surface-raised` vs `subtle`.** They are the same value in dark and different in
> light. `surface-raised` is white in light mode, so using it for a hover state on a
> white card makes the hover invisible. Elevation → `surface-raised`. Interaction and
> quiet fills → `subtle`.

### Indicator and reserved semantics

| Token | Class | Dark | Light | Meaning |
|---|---|---|---|---|
| `--color-accent` | `accent` | `#7b93f6` | `#4a5fd4` | The only saturated hue in the chrome: focus, active nav, primary buttons, the equity line |
| `--color-accent-hover` | `accent-hover` | `#99abff` | `#3a4dbb` | Accent hover |
| `--color-accent-ink` | `accent-ink` | `#0a0e15` | `#ffffff` | Text on an accent fill |
| `--color-accent-quiet` | `accent-quiet` | `rgba(123,147,246,.14)` | `rgba(74,95,212,.10)` | Accent wash (active nav row, accent badges) |
| `--color-gain` | `gain` | `#3ecf8e` | `#0f8a54` | **Reserved.** A number went up |
| `--color-loss` | `loss` | `#f4636d` | `#c8323f` | **Reserved.** A number went down |
| `--color-warn` | `warn` | `#e9a13b` | `#a56a05` | Caution: queued orders, coaching warnings, degraded data |
| `--color-gain-quiet` / `--color-loss-quiet` / `--color-warn-quiet` | `gain-quiet` … | 13% tints | 10% tints | Badge and row washes |

`src/lib/format.ts`'s `pnlColor(value)` emits `text-gain` / `text-loss` /
`text-muted`; all three resolve from these tokens.

### Chart palette

Consume these through `@/components/ui` (`charts.ts`), not by writing `var(--…)` by
hand.

| Token | Class | Value (both themes) | Hue |
|---|---|---|---|
| `--color-chart-1` | `chart-1` | `#6e8af0` | periwinkle |
| `--color-chart-2` | `chart-2` | `#b85fb2` | orchid |
| `--color-chart-3` | `chart-3` | `#bd720f` | bronze |
| `--color-chart-4` | `chart-4` | `#0b79a0` | azure |
| `--color-chart-5` | `chart-5` | `#956dd4` | violet |
| `--color-chart-6` | `chart-6` | `#10a6ad` | cyan |
| `--color-chart-other` | `chart-other` | `#4c5a70` | the "Other" bucket, deliberately mute |

The order was validated against the dark chart surface with the dataviz validator:
lightness band, chroma floor, adjacent-pair colour-vision separation (worst 8.3 ΔE
protan), normal-vision floor (worst 15.9 ΔE) and 3:1 contrast all pass. **Assign
slots in order and never cycle** — a seventh category folds into `CHART_OTHER` or
the chart becomes small multiples. Re-ordering the slots breaks the guarantee.

Sequential ramp (magnitude — heatmaps, intensity), one hue light→dark:
`--color-seq-1` `#c9d7fa` → `--color-seq-7` `#1b295a`.

Chart chrome: `--color-grid` (`#1b2432` dark / `#e7eaf0` light) and `--color-axis`
(`#2b3849` / `#c9d0dc`). Both must stay recessive — the data is the bright thing.

### Type

| Token | Value |
|---|---|
| `--font-sans` | **Archivo** (`next/font/google`, weights 400/500/600/700) → prose, labels, controls |
| `--font-mono` | **IBM Plex Mono** (400/500/600) → every number, symbol and timestamp |

Scale (`text-*`, each with a matching line height):

| Class | px | Use |
|---|---|---|
| `text-2xs` | 11 | Micro labels, keyboard hints, ribbon ticks |
| `text-xs` | 12 | Table meta, captions, hints |
| `text-sm` | 13 | Dense UI, table body, buttons |
| `text-base` | 15 | Body prose (the `<body>` default) |
| `text-lg` | 18 | Card and dialog titles |
| `text-xl` | 22 | Page headings |
| `text-2xl` | 28 | Stat values (`<Stat size="md">`) |
| `text-3xl` | 36 | Hero figure (`<Stat size="lg">`) |

Two utility classes, defined in `globals.css`:

- **`.num`** — mono + `font-variant-numeric: tabular-nums`. Put it on any element
  containing a number. `<Table>` applies it automatically to cells whose column is
  `numeric: true` (via a `data-numeric` attribute selector), and `<Stat>`/`<Delta>`
  apply it to their values.
- **`.label`** — 11px uppercase, `0.08em` tracking, muted. The label above every
  stat, section and table heading.

### Geometry and motion

`--radius-xs` 3px · `sm` 5px · `md` 8px · `lg` 12px · `xl` 16px →
`rounded-xs` … `rounded-xl`. Cards use `rounded-lg`, controls `rounded-md`.

`--shadow-raised` (cards lifting off), `--shadow-overlay` (dialogs, tooltips,
toasts) → `shadow-raised`, `shadow-overlay`. `--ease-out-instrument` is the app's
easing curve.

Keyframes available: `tick-up` / `tick-down` (utility classes `.tick-up`,
`.tick-down` — a 900ms directional flash for a value that just changed),
`shimmer`, `overlay-in`, `panel-in`, `toast-in`.

**`prefers-reduced-motion: reduce` collapses every animation and transition to
0.01ms globally.** You do not need to handle it per component.

---

## 3. UI primitives — `@/components/ui`

Every primitive is keyboard reachable, has a visible focus ring (a global
`:focus-visible` outline in the accent colour), and takes `className` for layout
tweaks. None of them use `any`.

### Button — `Button`, `IconButton`

```ts
ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "buy" | "sell";  // default "secondary"
  size?: "sm" | "md" | "lg";        // default "md" (h-7 / h-9 / h-11)
  loading?: boolean;                // swaps the icon for a spinner and disables
  icon?: ReactNode;                 // rendered before the label
  fullWidth?: boolean;
}
IconButtonProps extends Omit<ButtonProps, "children" | "icon"> {
  label: string;                    // required — the accessible name and title
  icon: ReactNode;
}
```

`buy` and `sell` are solid fills in the reserved hues — use them only for the order
ticket's submit. `danger` is the outlined destructive variant (cancel an order).
Both forward refs; `type` defaults to `"button"` so a button inside a form does not
submit by accident.

```tsx
<Button variant="buy" size="lg" fullWidth loading={placing}>Buy 3 AAPL</Button>
<IconButton variant="ghost" label="Remove from watchlist" icon={<X className="size-4" />} />
```

### Card — `Card`, `CardHeader`, `CardBody`, `CardFooter`, `Panel`

```ts
CardProps extends HTMLAttributes<HTMLDivElement> { flush?: boolean }   // flush drops the padding
CardHeaderProps { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string }
PanelProps extends Omit<CardProps, "title"> {
  title: ReactNode; description?: ReactNode; actions?: ReactNode; bodyFlush?: boolean;
}
```

`Panel` is `Card + CardHeader` and is what you want ~90% of the time. Use
`bodyFlush` when the body is a table or chart that should bleed to the edges.

```tsx
<Panel title="Open orders" description="These fill when the market reaches your price." bodyFlush>
  <Table … />
</Panel>
```

### Stat — `Stat`, `StatTile`, `StatGrid`, `Delta`

```ts
DeltaProps {
  value: number;                    // drives colour and arrow direction
  percent?: number;                 // shown when format is "percent" or "both"
  format?: "currency" | "percent" | "both";   // default "both"
  size?: "sm" | "md" | "lg";        // default "md"
  hideArrow?: boolean;
}
StatProps {
  label: ReactNode;
  value: ReactNode;                 // ALREADY FORMATTED — pass formatCurrency(x), not x
  delta?: ReactNode;                // normally a <Delta />
  explain?: string;                 // glossary key; adds the dotted explainer to the label
  size?: "sm" | "md" | "lg";        // value at text-lg / text-2xl / text-3xl
  loading?: boolean;                // renders a skeleton in place of the value
  valueClassName?: string;          // classes for the VALUE node — this is where a colour goes
  className?: string;               // classes for the WRAPPER
}
StatTileProps extends StatProps { aside?: ReactNode }   // pinned top-right, e.g. a Sparkline
StatGrid { columns?: 2 | 3 | 4 | 5; children }          // default 4; responsive
```

`Delta` renders `↗ +$12.34 (+1.24%)` — arrow, sign and colour, so direction survives
colour blindness. `value === 0` is muted with a level arrow.

> **Trap: colouring a stat value.** `className` lands on the **wrapper**, and the
> value node carries `text-text` on its own element — so a colour set on the wrapper
> is never inherited and `<StatTile className={pnlColor(x)}>` silently renders a P&L
> figure in neutral ink. It compiles, it throws nothing, it just does not work.
> Use **`valueClassName`**, which is merged last so `twMerge` lets it beat
> `text-text`:
>
> ```tsx
> <StatTile label="Realized P&L" explain="realized-pnl"
>           value={formatCurrency(pnl)} valueClassName={pnlColor(pnl)} />
> ```
>
> For a value that is a *change* rather than a level, prefer `<Delta>` in the
> `delta` slot — it already carries colour, sign and an arrow.

```tsx
<StatGrid>
  <StatTile label="Total equity" explain="equity" size="lg"
            value={formatCurrency(p.totalEquity)}
            delta={<Delta value={p.totalPnl} percent={p.totalPnlPercent} />}
            aside={<Sparkline data={equity} ariaLabel="Equity, last 30 days" />} />
</StatGrid>
```

### Table

```ts
Column<T> {
  id: string;                        // stable id, also the sort key
  header: ReactNode;
  explain?: string;                  // glossary key for a jargon heading
  cell: (row: T, index: number) => ReactNode;
  numeric?: boolean;                 // right-aligns AND applies mono/tabular figures
  sortValue?: (row: T) => number | string;   // omit to make the column unsortable
  width?: string;                    // a Tailwind width class, e.g. "w-28"
  secondary?: boolean;               // hidden below the lg breakpoint
  headerClassName?: string; cellClassName?: string;
}
TableProps<T> {
  columns: readonly Column<T>[];
  rows: readonly T[];
  rowKey: (row: T, index: number) => string;
  defaultSort?: { id: string; direction: "asc" | "desc" };
  onRowClick?: (row: T) => void;     // also makes rows focusable + Enter/Space activatable
  loading?: boolean;                 // renders SkeletonRows instead of the table
  empty?: ReactNode;                 // rendered when rows.length === 0; defaults to a bare EmptyState
  stickyHeader?: boolean;
  caption?: string;                  // screen-reader description
}
```

**Sorting contract:** sorting is client-side and lives entirely in the component.
A column is sortable **only if it has `sortValue`**. First click sorts numeric
columns descending and text columns ascending. `aria-sort` is set on the active
header. If you need server-side sorting, sort the `rows` you pass in and omit
`sortValue`.

**Always set `numeric: true` on price, quantity, percentage and P&L columns** — it
is what keeps every number column in the app on the same grid.

```tsx
const columns: Column<Position>[] = [
  { id: "symbol", header: "Symbol", cell: (p) => <span className="num font-medium">{p.symbol}</span>, sortValue: (p) => p.symbol },
  { id: "value", header: "Market value", explain: "allocation", numeric: true,
    cell: (p) => formatCurrency(p.marketValue), sortValue: (p) => p.marketValue },
];
<Table columns={columns} rows={positions} rowKey={(p) => p.symbol}
       defaultSort={{ id: "value", direction: "desc" }} caption="Your open positions" />
```

### Tabs — `Tabs`, `TabPanel`

```ts
TabItem<T extends string> { value: T; label: ReactNode; meta?: ReactNode; disabled?: boolean }
TabsProps<T extends string> {
  items: readonly TabItem<T>[];
  value: T; onValueChange: (value: T) => void;
  variant?: "underline" | "segmented";   // default "underline"
  size?: "sm" | "md";
  ariaLabel: string;                     // required
}
```

`underline` for page-level sections, `segmented` for inline switches (chart ranges,
buy/sell). Arrow keys, Home and End move between tabs with roving focus.

`TabPanel` is optional — use it only when you want the full ARIA relationship, and
it needs the same `useId()` base the `Tabs` instance generated, which `Tabs` does
not expose. In practice most pages just switch content on `value` and skip
`TabPanel`.

```tsx
<Tabs ariaLabel="Chart range" variant="segmented" size="sm"
      items={(["1D","5D","1M","6M","1Y"] as const).map((r) => ({ value: r, label: r }))}
      value={range} onValueChange={setRange} />
```

### Input — `Input`, `NumberInput`, `Textarea`, `FieldShell`

```ts
InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "prefix"> {
  label?: ReactNode; explain?: string; hint?: ReactNode; error?: string;
  prefix?: ReactNode;               // inside the field, e.g. "$"
  suffix?: ReactNode;               // inside the field, e.g. "shares"
  size?: "sm" | "md" | "lg";
}
NumberInputProps extends Omit<InputProps, "value" | "onChange" | "type"> {
  value: number | null;             // null means empty — this is not a string field
  onValueChange: (value: number | null) => void;
  min?: number; max?: number; step?: number;
  precision?: number;               // rounds on blur
}
TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode; explain?: string; hint?: ReactNode; error?: string;
}
FieldShellProps { label?, explain?, hint?, error?, required?, htmlFor: string, children }
```

`error` sets `aria-invalid`, colours the border, replaces the hint and is announced
via `role="alert"`. Labels, hints and errors are wired with `aria-describedby`
automatically; ids are generated if you do not pass one.

`NumberInput` deliberately uses `inputMode="decimal"`, **not** `type="number"`, so a
stray scroll wheel can never change an order quantity. Use `FieldShell` directly
only when wrapping a control that is not one of these three.

```tsx
<NumberInput label="Quantity" value={qty} onValueChange={setQty} suffix="shares"
             error={preview?.errors[0]} />
```

### Select

```ts
SelectOption<T extends string> { value: T; label: string; disabled?: boolean }
SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size" | "children"> {
  label?: ReactNode; explain?: string; hint?: ReactNode; error?: string;
  options: readonly SelectOption[];
  size?: "sm" | "md" | "lg";
  placeholder?: string;             // a disabled "" option shown first
}
```

Native `<select>` under the restyle, so keyboard and mobile behaviour is free.

### Toggle

```ts
ToggleProps {
  checked: boolean; onCheckedChange: (checked: boolean) => void;
  label?: ReactNode; description?: ReactNode; explain?: string;
  disabled?: boolean;
  ariaLabel?: string;               // REQUIRED when there is no visible label
}
```

`role="switch"` with `aria-checked`. With a `label` it lays out as a settings row
(label + description left, switch right); without one it renders the bare switch.

### Badge — `Badge`, `StatusPill`, `SidePill`, `AssetPill`

```ts
BadgeProps { tone?: "neutral" | "accent" | "gain" | "loss" | "warn" | "muted"; dot?: boolean; size?: "sm" | "md"; children }
StatusPill { status: OrderStatus; size?: "sm" | "md" }
SidePill   { side: "buy" | "sell"; size?: "sm" | "md" }
AssetPill  { assetClass: "stock" | "crypto" }
```

`StatusPill` owns the order-status vocabulary — **use it rather than printing
`order.status`**, so the words stay consistent everywhere:

| `OrderStatus` | Shown as | Tone |
|---|---|---|
| `pending` | Waiting | warn |
| `filled` | Filled | gain |
| `cancelled` | Cancelled | muted |
| `rejected` | Rejected | loss |
| `expired` | Expired | muted |

### Dialog — `Dialog`, `ConfirmDialog`

```ts
DialogProps {
  open: boolean; onClose: () => void;
  title: ReactNode; description?: ReactNode; footer?: ReactNode;
  size?: "sm" | "md" | "lg";        // max-w-sm / max-w-lg / max-w-2xl
  dismissOnBackdrop?: boolean;      // default true — set false for a form with unsaved work
  children: ReactNode;
}
ConfirmDialogProps {
  open, onClose, onConfirm: () => void;
  title: string; description: ReactNode;
  confirmLabel?: string; cancelLabel?: string;
  destructive?: boolean;            // red confirm button
  loading?: boolean;
}
```

**Non-obvious behaviour:** rendered in a portal on `document.body`; focus is trapped
inside the panel (Tab and Shift-Tab cycle), Escape closes, body scroll is locked
while open, focus lands on the first focusable element on open and is restored to
the trigger on close. It returns `null` when `open` is false — you can mount it
unconditionally. Put the primary action last in `footer` (it renders right).

### Toast — `ToastProvider`, `useToast`

Already mounted in `src/app/providers.tsx`. It is **imperative, not declarative**:

```ts
const { toast, dismiss } = useToast();

toast(options: ToastOptions): string   // returns an id
dismiss(id: string): void

ToastOptions {
  title: string;                    // past tense for a completed action: "Order placed"
  description?: ReactNode;
  tone?: "success" | "error" | "warning" | "info";   // default "info"
  durationMs?: number;              // default 5000; ERRORS DEFAULT TO 0 = stay until dismissed
  action?: { label: string; onClick: () => void };
}
```

At most 4 toasts are kept. `tone: "error"` renders `role="alert"`; everything else
`role="status"`. Use it for order confirmations and rejections — this is the app's
only transient feedback channel.

```tsx
placeOrder.mutate(input, {
  onSuccess: ({ order }) => toast({ tone: "success", title: "Order placed",
    description: `${order.side === "buy" ? "Bought" : "Sold"} ${order.quantity} ${order.symbol}.` }),
  onError: (e) => toast({ tone: "error", title: "Order rejected", description: errorMessage(e) }),
});
```

### Tooltip

```ts
TooltipProps {
  content: ReactNode;
  children: ReactElement;           // exactly ONE element — it receives the handlers and a ref
  placement?: "top" | "bottom";     // default "top"; flips automatically when it will not fit
  width?: "sm" | "md";              // max-w-56 / max-w-80
  delayMs?: number;                 // default 120
}
```

Portalled, so a cell with `overflow: hidden` cannot clip it. Opens on hover **and**
keyboard focus, closes on Escape or scroll, and wires `aria-describedby` on the
trigger. The child must accept a ref and DOM props — a plain `<button>` or `<span>`,
or a component that forwards them.

### Skeleton — `Skeleton`, `SkeletonRows`, `SkeletonStat`

```ts
SkeletonProps { className?: string; label?: string }   // label makes it a role="status"
SkeletonRows { rows?: number; className?: string }     // default 5
SkeletonStat { className?: string }                    // shaped like a StatTile
```

Size skeletons to the thing they replace. Give exactly one skeleton per loading
region a `label` so the region is announced once, not five times.

### EmptyState / ErrorState

```ts
EmptyStateProps {
  title: string;                    // a statement, not an apology
  description?: ReactNode;          // the next step, in one sentence
  icon?: ReactNode;
  action?: { label: string; onClick: () => void } | ReactNode;
  size?: "sm" | "md";
}
ErrorStateProps {
  title?: string;                   // default "Could not load this"
  message: string;                  // pass errorMessage(error) from @/lib/hooks
  onRetry?: () => void;             // renders a "Try again" button
  size?: "sm" | "md";
}
```

Pass `errorMessage(error)`, never `error.message` — it turns a 404 from a
not-yet-built endpoint into "This part of the app is not available yet."

### Sparkline

```ts
SparklineProps {
  data: readonly number[];          // chronological; fewer than 2 points renders a placeholder box
  width?: number;                   // default 72
  height?: number;                  // default 24
  tone?: "trend" | "accent" | "muted";   // default "trend" = green/red by first→last
  fill?: boolean;                   // gradient wash under the line
  baseline?: boolean;               // dotted line at the opening value
  ariaLabel: string;                // REQUIRED — this is data
}
```

No axes, no hover, no ticks. It belongs in table rows and stat tiles. Anything a
reader might want to inspect belongs in a real chart.

### Explain + `terms.ts`

```ts
ExplainProps {
  term: string;                     // key into TERMS
  children?: ReactNode;             // what to underline; defaults to the term's title
  asIcon?: boolean;                 // renders a "?" button instead of underlining text
}
```

The learning affordance: jargon gets a dotted accent underline **in place**, and the
plain-language definition appears on hover or keyboard focus. An unknown key renders
its children plainly rather than throwing, so copy can run ahead of the glossary.

Many primitives take an `explain` prop that wires this for you: `Stat`, `StatTile`,
`Input`, `NumberInput`, `Textarea`, `Select`, `Toggle` and `Column`.

**Adding a term** — append to `TERMS` in `src/components/ui/terms.ts`:

```ts
"cost-average": {
  title: "Dollar-cost averaging",
  body: "Buying a fixed dollar amount on a schedule…",   // ≤ ~40 words, second person, no other jargon
  category: "portfolio",                                  // orders | portfolio | performance | risk | market
},
```

Helpers, used by `/learn`:

```ts
getTerm(key: string): Term | undefined
TERM_CATEGORIES: Array<{ id: Term["category"]; title: string }>   // display order
termsByCategory(category): Array<[key, Term]>                     // alphabetical
```

**43 terms are seeded:**

- *orders* — `market-order`, `limit-order`, `stop-order`, `stop-limit-order`,
  `time-in-force`, `slippage`, `bid-ask-spread`, `notional`, `fill-price`
- *portfolio* — `equity`, `buying-power`, `reserved-cash`, `allocation`, `day-pnl`,
  `diversification`
- *performance* — `unrealized-pnl`, `realized-pnl`, `cost-basis`, `win-rate`,
  `profit-factor`, `expectancy`, `cagr`, `alpha`, `benchmark`, `holding-period`
- *risk* — `sharpe-ratio`, `sortino-ratio`, `max-drawdown`, `drawdown`,
  `volatility`, `beta`, `concentration`
- *market* — `market-hours`, `pre-market`, `after-hours`, `previous-close`,
  `volume`, `market-cap`, `pe-ratio`, `dividend-yield`, `eps`, `asset-class`,
  `fractional-shares`

`/learn` should render `TERM_CATEGORIES` → `termsByCategory(id)`; every term added
anywhere shows up there for free.

### charts.ts — the chart colour contract

```ts
CHART_SERIES: readonly string[]      // 6 `var(--color-chart-N)` strings, in slot order
CHART_OTHER: string
CHART_SEQUENTIAL: readonly string[]  // 7 steps, light → dark
CHART_DIVERGING: { negative; neutral; positive }   // loss ↔ gain, grey midpoint
CHART_CHROME: { surface, grid, axis, tick, label, crosshair, tooltipBg, tooltipBorder }
CANDLE_COLORS: { up, down, volumeUp, volumeDown }

seriesColor(index: number): string                       // folds to CHART_OTHER past slot 6
buildSeriesScale(labels: readonly string[]): Map<string, string>
resolveToken(token: string): string                      // "var(--x)" → real hex; client-side only
```

Rules, which the reviewer will check:

1. **Never a second y-axis.** Two measures of different scale are two charts, small
   multiples, or both indexed to a common base.
2. **Colour follows the entity, not its rank.** Build a `buildSeriesScale()` map
   once from the full, unfiltered label list and keep it stable when a filter
   changes the series count.
3. **Diverging = gain/loss.** `CHART_DIVERGING` is the only place the reserved hues
   appear in a chart, because there the polarity being encoded *is* P&L.
4. Legend present for ≥ 2 series; ≤ 4 series also get direct labels. Grid and axes
   stay recessive; lines 2px; markers ≥ 8px.
5. **Recharts resolves `var(--color-*)` directly; `lightweight-charts` does not.**
   Recharts writes its colours into SVG presentation attributes (`fill`, `stroke`),
   which the browser resolves, so passing `seriesColor(i)` or `CHART_CHROME.grid`
   straight through works and the chart follows the theme for free — confirmed in
   the analytics pages. `lightweight-charts` parses colour strings itself and
   chokes on `var(…)`, so **that** is the one place you need
   `resolveToken(CANDLE_COLORS.up)`, called inside an effect after mount and
   re-resolved when the theme changes. Do not reach for `resolveToken` in a
   Recharts component — it forfeits the theme switch for nothing.

```tsx
// Recharts — raw tokens, no resolution
<Pie data={slices}>{slices.map((s, i) => <Cell key={s.label} fill={seriesColor(i)} />)}</Pie>
<CartesianGrid stroke={CHART_CHROME.grid} />

// lightweight-charts — resolve first
useEffect(() => {
  series.applyOptions({ upColor: resolveToken(CANDLE_COLORS.up) });
}, [theme]);
```

---

## 4. App shell — `@/components/shell`

The shell is already mounted in `src/app/layout.tsx`. **Pages render only their own
content** — do not add a sidebar, header or providers.

### `AppShell`

`{ children }`. The frame: sidebar rail, the persistent account strip, the main
scroll region. It also mounts `useEngineHeartbeat()`, which keeps the tab you are
looking at in step with the engine. Fills do not depend on it — a background
worker ticks server-side every ~45s — so this is a responsiveness measure, not the
filling mechanism. Do not mount the heartbeat anywhere else.

### `Page` — use this for every route

```ts
PageProps {
  title: string;
  description?: ReactNode;          // one plain sentence saying what this page is for
  actions?: ReactNode;              // controls on the title row
  toolbar?: ReactNode;              // full-bleed row under the header, e.g. Tabs
  children: ReactNode;
}
```

Owns the `max-w-[1440px]`, the 24px gutters and the `<h1>`. Using it everywhere is
what keeps the pages feeling like one app.

### `Section`

`{ title, description?, actions?, children }` — a titled band inside a page, for
grouping panels. Renders an `<h2>`.

### `AccountStrip`, `MarketClock`, `SessionRibbon`

Already in the shell; you should not need to mount them. `SessionRibbon` is
exported (`{ state: MarketState | undefined }`) in case a page wants the trading-day
track inline. It draws the real 04:00–20:00 New York day with a marker at *now*, and
renders nothing time-dependent on the server, so it is hydration-safe.

### `Sidebar` and `NAV_ITEMS`

```ts
NavItem { href: string; label: string; icon: LucideIcon; blurb: string }
NAV_ITEMS: readonly NavItem[]
```

The seven routes, in session order: `/` Dashboard · `/markets` Markets · `/trade`
Trade · `/portfolio` Portfolio · `/analytics` Analytics · `/journal` Journal ·
`/learn` Learn. Import `NAV_ITEMS` if a page needs to link to a sibling with the
same label and blurb.

### Symbol search (⌘K / Ctrl-K)

```ts
useSymbolSearch(): {
  open(): void; close(): void; isOpen: boolean;
  setSelectHandler(handler: ((i: Instrument) => void) | null): void;
}
useSymbolSelect(handler: ((i: Instrument) => void) | null): void
<SymbolSearchTrigger className? />
```

The provider is mounted in `providers.tsx` and binds ⌘K/Ctrl-K globally. Choosing a
result stores it in a recents list (`localStorage`, 6 entries, shown when the query
is under two characters) and **by default navigates to
`/trade?symbol=<SYMBOL>`**.

To handle selection yourself while a page is mounted:

```tsx
const onPick = useCallback((i: Instrument) => setSymbol(i.symbol), []);
useSymbolSelect(onPick);        // reverts to the default navigation on unmount
```

Memoise the handler — `useSymbolSelect` re-registers whenever its identity changes.

### `ThemeToggle`

Already in the sidebar footer. Writes `<html data-theme>` and `localStorage`
(`stocker:theme`); a `beforeInteractive` script in the layout applies the stored
value before first paint. Never write the theme from an effect.

---

## 5. Client data layer — `@/lib/hooks`

TanStack Query v5. Every hook unwraps the `ApiResponse<T>` envelope and **throws on
`{ ok: false }`**, so `isError` is always meaningful and `data` is always the payload
type — never `{ ok, data }`.

### `fetcher.ts`

```ts
fetcher<T>(path, params?: QueryParams, signal?: AbortSignal): Promise<T>
mutator<T>(path, method: "POST" | "PATCH" | "PUT" | "DELETE", body?: unknown): Promise<T>
errorMessage(error: unknown): string
class ApiError extends Error { status: number; code?: string; get isMissing(): boolean }
```

`params` skips `undefined`, `null` and `""`. Use `fetcher`/`mutator` directly only
for an endpoint that has no hook yet.

### `keys.ts`

`qk` builds every query key (`qk.portfolio()`, `qk.quotes(symbols)`,
`qk.candles(symbol, range, interval?)`, …). `ACCOUNT_KEYS` is the list of families a
fill can move — cash, positions, orders, trades, analytics. Use `qk` rather than
inline arrays so an invalidation cannot miss a view.

### Market data — `useMarket.ts`

| Hook | Signature | Returns / behaviour |
|---|---|---|
| `useMarketStatus()` | — | `{ stock: MarketState; nextOpen: number; nextClose: number }`. Polls every 60s while the tab is visible. Everything else that polls asks this first. |
| `useQuotes(symbols, opts?)` | `readonly string[]`, `{ live?: boolean; enabled?: boolean }` | `Quote[]`. **Polls every 15s only while the tab is visible AND (the stock session is open OR the set contains a `-USD` symbol).** De-dupes and sorts the symbol list, keeps previous data across key changes. Disabled on an empty list. |
| `useQuote(symbol, opts?)` | `string \| null` | The same result plus a `quote` convenience field. |
| `useCandles(symbol, range, interval?)` | `CandleRange`, `CandleInterval?` | `Candle[]`, 60s stale time, disabled without a symbol. |
| `useProfile(symbol)` | `string \| null` | `InstrumentProfile`, 15min stale time. |
| `useMovers()` | — | `{ gainers; losers; actives; crypto }`, polls every 60s while visible. |
| `useSearch(query, debounceMs?)` | `string`, default 180 | `Instrument[]`. **Debounces internally** — pass raw keystrokes. Queries under 2 characters never hit the network. |

### Portfolio — `usePortfolio.ts`

| Hook | Returns | Polling |
|---|---|---|
| `usePortfolio()` | `PortfolioSummary` | every 20s while visible **and** the market is open |
| `usePositions()` | `Position[]` | same |
| `useTrades(limit?)` | `Trade[]` | none, 30s stale |
| `useAnalytics(benchmark?)` | `AnalyticsResponse` | none, 60s stale |

### Orders — `useOrders.ts`

```ts
useOrders({ status?: OrderStatus | "open"; limit?: number }): UseQueryResult<Order[]>

usePlaceOrder(): UseMutationResult<{ order: Order; fills: Fill[] }, Error, PlaceOrderInput>
useCancelOrder(): UseMutationResult<Order, Error, /* order id */ string>
useOrderPreview(): UseMutationResult<OrderPreview, Error, PlaceOrderInput>
useEngineHeartbeat(): void
```

- `usePlaceOrder` invalidates **all of `ACCOUNT_KEYS` plus the journal** (an order's
  rationale becomes a journal entry server-side).
- `useCancelOrder` invalidates `ACCOUNT_KEYS`.
- `useOrderPreview` is a **mutation, not a query**, because the trader edits the
  ticket continuously and the caller decides when a preview is worth asking for.
  Call `.mutate(input)` on a debounce and read `.data`. `OrderPreview` is exported
  from here as a client-side mirror of the engine's definition (CONTRACTS §4) —
  `errors` non-empty means the submit button stays disabled; `warnings` is
  non-blocking coaching; `willQueue` means it rests until the next open.
- `useEngineHeartbeat` POSTs `/api/engine/tick` every 20s while the tab is visible
  and invalidates the account when anything filled or expired. **Already mounted in
  `AppShell` — do not mount it again.**

  It is **not** what makes orders fill. A background worker
  (`src/lib/engine/worker.ts`, started by `src/instrumentation.ts`) runs the same
  `tick()` server-side every ~45s, so resting orders fill with no browser open —
  and if the server itself was down across a session open, the order is caught up
  at that session's real historical opening price rather than expired. The hook
  exists so a fill appears in the tab you are watching right away instead of up to
  a worker interval later. `tick()` guards against overlapping runs (a second call
  awaits the first), so the two callers cannot double-fill, and calling the route
  concurrently is safe. Removing the hook would cost responsiveness, not
  correctness.

### Watchlist, journal, settings

```ts
useWatchlist(): UseQueryResult<WatchlistItem[]>
useAddToWatchlist():      Mutation<WatchlistItem[], Error, { symbol: string; note?: string }>
useRemoveFromWatchlist(): Mutation<WatchlistItem[], Error, /* symbol */ string>

useJournal(): UseQueryResult<JournalEntry[]>
useCreateJournalEntry(): Mutation<JournalEntry, Error, { symbol?: string | null; title: string; body: string; tags?: string[] }>
useUpdateJournalEntry(): Mutation<JournalEntry, Error, { id: string } & Partial<NewJournalEntry>>
useDeleteJournalEntry(): Mutation<{ id: string }, Error, /* id */ string>

useSettings(): UseQueryResult<TradingSettings>
useUpdateSettings(): Mutation<TradingSettings, Error, Partial<TradingSettings>>
useResetAccount():   Mutation<Account, Error, void>   // posts { confirm: true }; ALWAYS behind a ConfirmDialog
```

Each mutation invalidates its own family; `useResetAccount` invalidates
`ACCOUNT_KEYS` plus the journal.

### `usePageVisible()`

`boolean` — whether the tab is in the foreground. Already used by the polling hooks;
reach for it if you add a timer of your own.

### Query defaults (`providers.tsx`)

15s stale time, 5min gc, refetch on window focus and reconnect, **no retry on any
4xx** (a missing endpoint or a rejected order will not start working on the third
attempt), 2 retries otherwise, mutations never retry.

---

## 6. Patterns

### A page

```tsx
"use client";

export default function PortfolioPage() {
  const positions = usePositions();

  return (
    <Page title="Portfolio" description="What you own, and how each position is doing.">
      <Section title="Positions">
        <Panel title="Open positions" bodyFlush>
          {positions.isError ? (
            <ErrorState message={errorMessage(positions.error)} onRetry={() => positions.refetch()} />
          ) : (
            <Table
              columns={columns}
              rows={positions.data ?? []}
              rowKey={(p) => p.symbol}
              loading={positions.isPending}
              empty={<EmptyState title="You do not own anything yet"
                                 description="Buy your first position from the Trade page."
                                 action={{ label: "Place an order", onClick: () => router.push("/trade") }} />}
            />
          )}
        </Panel>
      </Section>
    </Page>
  );
}
```

### Loading, error and empty — the same three branches everywhere

1. **`isPending`** → a `Skeleton` shaped like the real thing (or `loading` on
   `Table` / `Stat`). Never a spinner in place of a whole page.
2. **`isError`** → `<ErrorState message={errorMessage(error)} onRetry={…} />`.
   Always `errorMessage()`, so a not-yet-built endpoint reads as "not available
   yet" rather than a 404.
3. **empty data** → `<EmptyState>` naming the next action. An empty screen is an
   invitation, not an apology.

Never invent placeholder numbers to fill a loading state — an unreal price on screen
is worse than no price.

### Horizontal overflow

**The page must never scroll sideways, at any width.** Wide content — tables,
charts, code — scrolls inside its own `overflow-x-auto` box. Two rules keep that
true, and both have bitten this codebase:

**1. A flex or grid item will not shrink below its content unless you let it.**
A flex item's `min-width` defaults to `auto`, i.e. its min-content width, so a
`flex-1` column full of long numbers pushes straight through the viewport instead
of shrinking. Put **`min-w-0`** on any flex/grid child that contains text, a table
or a chart. This is what made the account strip overflow by 111px below 900px.

**2. `sr-only` is `position: absolute`, and absolute elements escape a scroll box
unless something positions them.** An absolutely positioned element's clip comes
from its *containing block*, not its DOM parent — so a `sr-only` span with no
positioned ancestor belongs to `<body>`. Inside a horizontally scrolled table it
gets laid out at the cell's absolute x, ignores the `overflow-x-auto` clip, and
extends the **root's** scrollable width. The page then pans sideways while every
element looks correctly contained, which makes it very hard to spot.

> Anything containing `sr-only` (or any `absolute` child) needs `relative` on a
> wrapper. `Delta` and `Table`'s scroll container both carry it now; if you write
> a component with visually-hidden text, do the same.

**Verify by measuring, not by eye** — a 1px overflow looks fine and still scrolls:

```js
// 0 / 0 at every width, on every route
document.documentElement.scrollWidth - document.documentElement.clientWidth;
window.scrollTo(9999, 0), window.scrollX;   // must stay 0
```

`documentElement.scrollWidth` alone is not enough: a table correctly scrolling
inside its own box also inflates it. The pan test is the one that distinguishes a
real defect from a contained one.

### Hairline metric grids

Dashboard-style metric grids are everywhere in this app, and **a partly-filled last
row is the normal case, not the exception**. Do not build the seams with
`gap-px bg-border` — the grid background shows through wherever the last row runs
out of cells, and you get a bare slab of border colour.

Draw the seams on the cells instead, and pull the trailing edges under the
container with negative margins so the outer border is not doubled:

```tsx
<Card flush className="overflow-hidden">
  <div className="grid grid-cols-2 lg:grid-cols-4 -mb-px -mr-px">
    {metrics.map((m) => (
      <div key={m.id} className="border-b border-r border-border p-4">
        <Stat size="sm" label={m.label} explain={m.term} value={m.value} />
      </div>
    ))}
  </div>
</Card>
```

Any number of cells now looks deliberate. `/design` renders this with a six-item
list in a four-column grid so the half-empty row is visible.

Use `StatGrid` instead when the tiles are separate bordered cards with gaps between
them; use this pattern when they share one panel.

### Writing numbers

Always through `@/lib/format`: `formatCurrency`, `formatSignedCurrency`,
`formatPercent`, `formatQuantity`, `formatCompact`, `formatDate`, `formatDateTime`,
`formatDuration`, `pnlColor`. Put `.num` on any element carrying a number that is
not already inside a `numeric` table column, a `Stat` or a `Delta`.

### Copy

Sentence case. Active voice. A control says what happens: "Place order", not
"Submit" — and the toast that follows says "Order placed". Name things the way the
trader thinks of them ("Waiting", not "PENDING"). Errors say what went wrong and
what to do; they do not apologise.

### Accessibility, already built in

Global `:focus-visible` ring; a "Skip to content" link to `#main`; `Dialog` traps
focus and restores it; `Tabs` does roving focus with arrow keys; the ⌘K palette is a
`role="combobox"` + `listbox` with `aria-activedescendant`; `Table` sets `scope`,
`aria-sort` and a `caption`; `Toggle` is `role="switch"`; every icon-only control
takes a required `label`; `Sparkline` requires `ariaLabel`; decorative SVG is
`aria-hidden`; `prefers-reduced-motion` is honoured globally.

What is **your** job on a feature page: give every icon-only button a `label`, every
`Sparkline` an `ariaLabel`, every `Tabs` an `ariaLabel`, every chart a legend or
direct labels, and never encode meaning in colour alone.
