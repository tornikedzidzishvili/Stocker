/** Stocker UI primitives. Import from `@/components/ui`. */

export { Button, IconButton, type ButtonProps, type ButtonSize, type ButtonVariant, type IconButtonProps } from "./Button";
export { Card, CardBody, CardFooter, CardHeader, Panel, type CardProps, type PanelProps } from "./Card";
export { Delta, Stat, StatGrid, StatTile, type DeltaProps, type StatProps, type StatTileProps } from "./Stat";
export { Table, type Column, type SortDirection, type TableProps } from "./Table";
export { TabPanel, Tabs, type TabItem, type TabsProps } from "./Tabs";
export { FieldShell, Input, NumberInput, Textarea, type InputProps, type NumberInputProps, type TextareaProps } from "./Input";
export { Select, type SelectOption, type SelectProps } from "./Select";
export { Toggle, type ToggleProps } from "./Toggle";
export { AssetPill, Badge, SidePill, StatusPill, type BadgeProps, type BadgeTone } from "./Badge";
export { ConfirmDialog, Dialog, type ConfirmDialogProps, type DialogProps } from "./Dialog";
export { ToastProvider, useToast, type ToastOptions, type ToastTone } from "./Toast";
export { Tooltip, type TooltipProps } from "./Tooltip";
export { Skeleton, SkeletonRows, SkeletonStat, type SkeletonProps } from "./Skeleton";
export { EmptyState, ErrorState, type EmptyStateProps, type ErrorStateProps } from "./EmptyState";
export { Sparkline, type SparklineProps } from "./Sparkline";
export { Explain, type ExplainProps } from "./Explain";
export { TERMS, TERM_CATEGORIES, getTerm, termsByCategory, type Term, type TermKey } from "./terms";
export {
  CANDLE_COLORS,
  CHART_CHROME,
  CHART_DIVERGING,
  CHART_OTHER,
  CHART_SEQUENTIAL,
  CHART_SERIES,
  buildSeriesScale,
  resolveToken,
  seriesColor,
} from "./charts";
