import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/format";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Removes the inner padding so a table or chart can bleed to the edges. */
  flush?: boolean;
}

export function Card({ flush = false, className, children, ...rest }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-surface seam",
        flush ? "" : "p-4",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export interface CardHeaderProps {
  title: ReactNode;
  /** One line of plain-language context under the title. */
  description?: ReactNode;
  /** Controls pinned to the right of the title row. */
  actions?: ReactNode;
  className?: string;
}

export function CardHeader({ title, description, actions, className }: CardHeaderProps) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4 border-b border-border px-4 py-3",
        className,
      )}
    >
      <div className="min-w-0">
        <h2 className="truncate text-sm font-semibold text-text">{title}</h2>
        {description ? (
          <p className="mt-0.5 text-xs text-muted">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function CardBody({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("p-4", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardFooter({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 border-t border-border px-4 py-3",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

/**
 * A titled panel — the shape most of the app is built from. Use `Card` +
 * `CardHeader` directly when you need something non-standard.
 */
export interface PanelProps extends Omit<CardProps, "title"> {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Skip the body padding, e.g. for a full-bleed table. */
  bodyFlush?: boolean;
}

export function Panel({
  title,
  description,
  actions,
  bodyFlush = false,
  className,
  children,
  ...rest
}: PanelProps) {
  return (
    <Card flush className={cn("overflow-hidden", className)} {...rest}>
      <CardHeader title={title} description={description} actions={actions} />
      {bodyFlush ? children : <CardBody>{children}</CardBody>}
    </Card>
  );
}
