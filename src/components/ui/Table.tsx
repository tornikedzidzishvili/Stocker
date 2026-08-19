"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/format";
import { Explain } from "./Explain";
import { SkeletonRows } from "./Skeleton";
import { EmptyState } from "./EmptyState";

export type SortDirection = "asc" | "desc";

export interface Column<T> {
  /** Stable identifier; also the sort key. */
  id: string;
  header: ReactNode;
  /** Glossary key for a jargon column heading. */
  explain?: string;
  /** Cell contents. Numeric cells get mono + tabular figures automatically. */
  cell: (row: T, index: number) => ReactNode;
  /**
   * Marks the column as numeric: right-aligned, mono, tabular. Set this on
   * every price, quantity, percentage and P&L column.
   */
  numeric?: boolean;
  /** Return the value to sort by. Omit to make the column unsortable. */
  sortValue?: (row: T) => number | string;
  /** Tailwind width class, e.g. "w-28". */
  width?: string;
  /** Hide below the `lg` breakpoint. */
  secondary?: boolean;
  headerClassName?: string;
  cellClassName?: string;
}

export interface TableProps<T> {
  columns: readonly Column<T>[];
  rows: readonly T[];
  /** Stable React key per row. */
  rowKey: (row: T, index: number) => string;
  /** Column id to sort by initially. */
  defaultSort?: { id: string; direction: SortDirection };
  onRowClick?: (row: T) => void;
  loading?: boolean;
  /** Rendered in place of the body when there are no rows. */
  empty?: ReactNode;
  /** Sticky header — for long tables inside a scroll container. */
  stickyHeader?: boolean;
  /** Screen-reader description of the table's purpose. */
  caption?: string;
  className?: string;
}

/**
 * The app's one table. Sorting is client-side and lives here so no page has to
 * reimplement it, and numeric columns are declared rather than styled by hand —
 * that is what keeps every price column in the app aligned to the same grid.
 */
export function Table<T>({
  columns,
  rows,
  rowKey,
  defaultSort,
  onRowClick,
  loading = false,
  empty,
  stickyHeader = false,
  caption,
  className,
}: TableProps<T>) {
  const [sort, setSort] = useState<{ id: string; direction: SortDirection } | null>(
    defaultSort ?? null,
  );

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const column = columns.find((c) => c.id === sort.id);
    if (!column?.sortValue) return rows;
    const factor = sort.direction === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const left = column.sortValue!(a);
      const right = column.sortValue!(b);
      if (typeof left === "number" && typeof right === "number") {
        return (left - right) * factor;
      }
      return String(left).localeCompare(String(right)) * factor;
    });
  }, [rows, sort, columns]);

  const toggleSort = (column: Column<T>) => {
    if (!column.sortValue) return;
    setSort((current) => {
      if (current?.id !== column.id) {
        // Numbers are most useful biggest-first; text alphabetical.
        return { id: column.id, direction: column.numeric ? "desc" : "asc" };
      }
      return { id: column.id, direction: current.direction === "asc" ? "desc" : "asc" };
    });
  };

  if (loading) return <SkeletonRows rows={6} className={cn("p-4", className)} />;

  if (rows.length === 0) {
    return (
      <div className={className}>
        {empty ?? <EmptyState title="Nothing here yet" />}
      </div>
    );
  }

  return (
    // `relative` contains any absolutely positioned cell content — `sr-only`
    // text especially — inside the scroll box. Without it such an element's
    // containing block is <body>, so it escapes this clip and makes the page
    // itself scroll sideways.
    <div className={cn("relative w-full overflow-x-auto", className)}>
      <table className="w-full border-collapse text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead
          className={cn(
            "border-b border-border",
            stickyHeader && "sticky top-0 z-10 bg-surface",
          )}
        >
          <tr>
            {columns.map((column) => {
              const active = sort?.id === column.id;
              const sortable = Boolean(column.sortValue);
              const Icon = !active
                ? ChevronsUpDown
                : sort?.direction === "asc"
                  ? ChevronUp
                  : ChevronDown;
              return (
                <th
                  key={column.id}
                  scope="col"
                  data-numeric={column.numeric ? "true" : undefined}
                  aria-sort={
                    active ? (sort.direction === "asc" ? "ascending" : "descending") : undefined
                  }
                  className={cn(
                    "label px-3 py-2 font-medium",
                    column.numeric ? "text-right" : "text-left",
                    column.width,
                    column.secondary && "hidden lg:table-cell",
                    column.headerClassName,
                  )}
                >
                  {/* The sort control and the explainer are siblings, never
                      nested — a button inside a button is invalid HTML and
                      swallows the inner click. */}
                  <span className="inline-flex items-center gap-1">
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(column)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-xs transition-colors hover:text-text",
                          active && "text-text",
                          column.numeric && "flex-row-reverse",
                        )}
                      >
                        {column.header}
                        <Icon aria-hidden className="size-3 opacity-60" />
                      </button>
                    ) : column.explain ? (
                      <Explain term={column.explain}>{column.header}</Explain>
                    ) : (
                      column.header
                    )}
                    {sortable && column.explain ? (
                      <Explain term={column.explain} asIcon />
                    ) : null}
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row, index) => (
            <tr
              key={rowKey(row, index)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              onKeyDown={
                onRowClick
                  ? (event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onRowClick(row);
                      }
                    }
                  : undefined
              }
              className={cn(
                "border-b border-border/60 last:border-0",
                onRowClick &&
                  "cursor-pointer transition-colors hover:bg-subtle focus-visible:bg-subtle",
              )}
            >
              {columns.map((column) => (
                <td
                  key={column.id}
                  data-numeric={column.numeric ? "true" : undefined}
                  className={cn(
                    "px-3 py-2.5 align-middle",
                    column.numeric ? "text-right" : "text-left",
                    column.secondary && "hidden lg:table-cell",
                    column.cellClassName,
                  )}
                >
                  {column.cell(row, index)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
