"use client";

import { forwardRef, useId, type ReactNode, type SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/format";
import { FieldShell } from "./Input";

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SelectProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size" | "children"> {
  label?: ReactNode;
  explain?: string;
  hint?: ReactNode;
  error?: string;
  options: readonly SelectOption[];
  size?: "sm" | "md" | "lg";
  placeholder?: string;
}

const HEIGHTS = { sm: "h-8 text-xs", md: "h-9 text-sm", lg: "h-11 text-base" } as const;

/** The native select, restyled. Native keeps the keyboard and mobile behaviour free. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, explain, hint, error, options, size = "md", placeholder, className, id, ...rest },
  ref,
) {
  const generated = useId();
  const fieldId = id ?? generated;

  return (
    <FieldShell
      label={label}
      explain={explain}
      hint={hint}
      error={error}
      required={rest.required}
      htmlFor={fieldId}
    >
      <div className="relative">
        <select
          ref={ref}
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined
          }
          className={cn(
            "w-full appearance-none rounded-md border border-border bg-surface-sunken",
            "pl-3 pr-9 text-text transition-colors duration-150",
            "hover:border-border-strong",
            "focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "aria-[invalid=true]:border-loss",
            HEIGHTS[size],
            className,
          )}
          {...rest}
        >
          {placeholder ? (
            <option value="" disabled>
              {placeholder}
            </option>
          ) : null}
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-muted"
        />
      </div>
    </FieldShell>
  );
});
