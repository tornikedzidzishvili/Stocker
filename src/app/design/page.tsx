"use client";

/**
 * Living reference for the design system. Not a product page — it exists so
 * every primitive can be seen side by side in both themes, and so a change to
 * a token is visible somewhere before it ships. Safe to delete.
 */

import { useState } from "react";
import { Flame, Plus } from "lucide-react";
import { Page, Section } from "@/components/shell";
import {
  Badge,
  Button,
  Card,
  CHART_SERIES,
  ConfirmDialog,
  Delta,
  EmptyState,
  ErrorState,
  Explain,
  IconButton,
  Input,
  NumberInput,
  Panel,
  Select,
  SidePill,
  Skeleton,
  Sparkline,
  Stat,
  StatGrid,
  StatTile,
  StatusPill,
  Table,
  Tabs,
  Textarea,
  Toggle,
  Tooltip,
  useToast,
  type Column,
} from "@/components/ui";
import { formatCurrency, formatPercent, pnlColor } from "@/lib/format";

interface Row {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  value: number;
}

const ROWS: Row[] = [
  { symbol: "AAPL", name: "Apple Inc.", price: 231.4, change: 2.14, changePercent: 0.93, value: 1388.4 },
  { symbol: "MSFT", name: "Microsoft Corp.", price: 428.12, change: -3.9, changePercent: -0.9, value: 856.24 },
  { symbol: "BTC-USD", name: "Bitcoin", price: 64211.05, change: 1420.8, changePercent: 2.27, value: 642.11 },
  { symbol: "SPY", name: "SPDR S&P 500 ETF", price: 552.9, change: 0, changePercent: 0, value: 2211.6 },
];

const COLUMNS: Column<Row>[] = [
  { id: "symbol", header: "Symbol", cell: (r) => <span className="num font-medium">{r.symbol}</span>, sortValue: (r) => r.symbol },
  { id: "name", header: "Name", cell: (r) => <span className="text-muted">{r.name}</span>, sortValue: (r) => r.name, secondary: true },
  { id: "price", header: "Price", numeric: true, cell: (r) => formatCurrency(r.price), sortValue: (r) => r.price },
  {
    id: "change",
    header: "Today",
    numeric: true,
    cell: (r) => <Delta value={r.change} percent={r.changePercent} size="sm" />,
    sortValue: (r) => r.changePercent,
  },
  {
    id: "value",
    header: "Market value",
    explain: "allocation",
    numeric: true,
    cell: (r) => formatCurrency(r.value),
    sortValue: (r) => r.value,
  },
];

const SERIES = [12, 14, 13, 17, 16, 19, 18, 22, 21, 25, 24, 28];

export default function DesignSystemPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState("all");
  const [seg, setSeg] = useState("1M");
  const [qty, setQty] = useState<number | null>(10);
  const [on, setOn] = useState(true);
  const [confirming, setConfirming] = useState(false);

  return (
    <Page
      title="Design system"
      description="Every primitive, in one place. Delete this route once the app is built out."
      actions={<Button variant="primary" icon={<Plus className="size-3.5" />}>Primary action</Button>}
    >
      <Section title="Tokens" description="Chassis, ink, reserved semantics, chart slots.">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {[
            ["bg", "bg-bg"],
            ["surface", "bg-surface"],
            ["surface-raised", "bg-surface-raised"],
            ["subtle", "bg-subtle"],
            ["border-strong", "bg-border-strong"],
            ["accent", "bg-accent"],
            ["gain", "bg-gain"],
            ["loss", "bg-loss"],
            ["warn", "bg-warn"],
            ["muted", "bg-muted"],
            ["faint", "bg-faint"],
          ].map(([name, cls]) => (
            <div key={name} className="rounded-md border border-border p-2">
              <div className={`h-10 rounded-sm ${cls}`} />
              <p className="num mt-1.5 text-2xs text-muted">{name}</p>
            </div>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {CHART_SERIES.map((color, index) => (
            <div key={color} className="rounded-md border border-border p-2">
              <div className="h-8 rounded-sm" style={{ background: color }} />
              <p className="num mt-1.5 text-2xs text-muted">chart-{index + 1}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Stats" description="The unit every number is served in.">
        <StatGrid>
          <StatTile
            label="Total equity"
            explain="equity"
            value={formatCurrency(5231.44)}
            delta={<Delta value={231.44} percent={4.63} />}
            aside={<Sparkline data={SERIES} ariaLabel="Equity over the last 12 days" />}
          />
          <StatTile label="Day P&L" explain="day-pnl" value={formatCurrency(-42.1)} delta={<Delta value={-42.1} percent={-0.8} />} />
          <StatTile label="Win rate" explain="win-rate" value="62%" delta={<Delta value={0} percent={0} format="percent" />} />
          <StatTile label="Sharpe ratio" explain="sharpe-ratio" value="1.24" loading />
        </StatGrid>
        <p className="mt-3 text-xs text-muted">
          Colouring a stat value uses <code className="num">valueClassName</code>, never{" "}
          <code className="num">className</code> — the wrapper cannot reach the value node.
        </p>
        <StatGrid columns={3} className="mt-2">
          <StatTile label="Realized P&L" explain="realized-pnl" value={formatCurrency(412.9)} valueClassName={pnlColor(412.9)} />
          <StatTile label="Realized P&L" explain="realized-pnl" value={formatCurrency(-118.25)} valueClassName={pnlColor(-118.25)} />
          <StatTile label="Realized P&L" explain="realized-pnl" value={formatCurrency(0)} valueClassName={pnlColor(0)} />
        </StatGrid>
      </Section>

      <Section
        title="Hairline grid"
        description="The house pattern for metric grids. The last row is deliberately half empty — the seams stop where the cells stop."
      >
        <Card flush className="overflow-hidden">
          <div className="grid grid-cols-2 lg:grid-cols-4 -mb-px -mr-px">
            {[
              ["Win rate", "62%", "win-rate"],
              ["Profit factor", "1.84", "profit-factor"],
              ["Expectancy", formatCurrency(12.4), "expectancy"],
              ["Max drawdown", "8.20%", "max-drawdown"],
              ["Sharpe ratio", "1.24", "sharpe-ratio"],
              ["Volatility", "14.60%", "volatility"],
            ].map(([label, value, term]) => (
              <div key={label} className="border-b border-r border-border p-4">
                <Stat size="sm" label={label} explain={term} value={value} />
              </div>
            ))}
          </div>
        </Card>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Cancel order</Button>
          <Button variant="buy">Buy</Button>
          <Button variant="sell">Sell</Button>
          <Button variant="primary" loading>Placing</Button>
          <Button variant="secondary" disabled>Disabled</Button>
          <IconButton variant="secondary" label="Add to watchlist" icon={<Flame className="size-4" />} />
          <Button variant="secondary" size="sm">Small</Button>
          <Button variant="secondary" size="lg">Large</Button>
        </div>
      </Section>

      <Section title="Badges and pills">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status="pending" />
          <StatusPill status="filled" />
          <StatusPill status="cancelled" />
          <StatusPill status="rejected" />
          <StatusPill status="expired" />
          <SidePill side="buy" />
          <SidePill side="sell" />
          <Badge tone="accent">Accent</Badge>
          <Badge tone="warn">Queued for open</Badge>
          <Badge tone="muted">Stock</Badge>
        </div>
      </Section>

      <Section title="Tabs">
        <div className="space-y-4">
          <Tabs
            ariaLabel="Order filter"
            items={[
              { value: "all", label: "All", meta: "18" },
              { value: "open", label: "Working", meta: "2" },
              { value: "filled", label: "Filled", meta: "16" },
            ]}
            value={tab}
            onValueChange={setTab}
          />
          <Tabs
            ariaLabel="Chart range"
            variant="segmented"
            size="sm"
            items={["1D", "5D", "1M", "6M", "1Y"].map((r) => ({ value: r, label: r }))}
            value={seg}
            onValueChange={setSeg}
          />
        </div>
      </Section>

      <Section title="Form controls">
        <div className="grid gap-4 sm:grid-cols-3">
          <Input label="Symbol" placeholder="AAPL" hint="Ticker or company name." />
          <NumberInput label="Quantity" explain="fractional-shares" value={qty} onValueChange={setQty} suffix="shares" />
          <Input label="Limit price" explain="limit-order" prefix="$" placeholder="0.00" error="Above your buying power." />
          <Select
            label="Time in force"
            explain="time-in-force"
            options={[
              { value: "day", label: "Day — expires at the close" },
              { value: "gtc", label: "Good till cancelled" },
            ]}
          />
          <Textarea label="Why this trade?" hint="Becomes a journal entry you can review later." />
          <div className="space-y-4">
            <Toggle checked={on} onCheckedChange={setOn} label="Enforce market hours" explain="market-hours" description="Reject stock orders outside 09:30–16:00 ET instead of queueing them." />
          </div>
        </div>
      </Section>

      <Section title="Table" description="Sortable, right-aligned numerics, tabular figures.">
        <Panel title="Positions" description="Click a heading to sort." bodyFlush>
          <Table columns={COLUMNS} rows={ROWS} rowKey={(r) => r.symbol} defaultSort={{ id: "value", direction: "desc" }} caption="Example positions" />
        </Panel>
      </Section>

      <Section title="Overlays and feedback">
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => toast({ title: "Order placed", description: "Bought 3 AAPL at $231.40.", tone: "success", action: { label: "View order", onClick: () => {} } })}>
            Success toast
          </Button>
          <Button onClick={() => toast({ title: "Order rejected", description: "Not enough buying power for 40 shares.", tone: "error" })}>
            Error toast
          </Button>
          <Button onClick={() => toast({ title: "Queued for the open", description: "The market is closed. This fills at 09:30 ET.", tone: "warning" })}>
            Warning toast
          </Button>
          <Button onClick={() => setConfirming(true)} variant="danger">Confirm dialog</Button>
          <Tooltip content="A plain tooltip on any element.">
            <Button variant="ghost">Hover me</Button>
          </Tooltip>
          <span className="text-sm text-muted">
            Inline jargon: your <Explain term="profit-factor">profit factor</Explain> is {formatPercent(1.4)} above break-even.
            <Explain term="expectancy" asIcon />
          </span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Panel title="Loading" bodyFlush>
            <div className="space-y-2 p-4">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          </Panel>
          <Panel title="Empty" bodyFlush>
            <EmptyState size="sm" title="No open orders" description="Orders you place will rest here until they fill." action={{ label: "Place an order", onClick: () => {} }} />
          </Panel>
          <Panel title="Error" bodyFlush>
            <ErrorState size="sm" message="This part of the app is not available yet." onRetry={() => {}} />
          </Panel>
        </div>
      </Section>

      <Section title="Sparklines">
        <div className="flex flex-wrap items-center gap-6">
          <Sparkline data={SERIES} ariaLabel="Rising series" />
          <Sparkline data={[...SERIES].reverse()} ariaLabel="Falling series" />
          <Sparkline data={SERIES} tone="accent" fill baseline ariaLabel="Accent series with fill" width={140} height={40} />
          <Stat label="Since you bought" value={formatCurrency(1388.4)} delta={<Delta value={88.4} percent={6.8} size="sm" />} size="sm" />
        </div>
      </Section>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => setConfirming(false)}
        destructive
        title="Reset your account?"
        description="This deletes every position, order and trade, and puts your cash back to $5,000. Your journal stays."
        confirmLabel="Reset account"
      />
    </Page>
  );
}
