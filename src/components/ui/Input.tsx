"use client";

import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/format";
import { Explain } from "./Explain";

const FIELD = [
  "w-full rounded-md border border-border bg-surface-sunken px-3 text-text",
  "placeholder:text-faint",
  "transition-colors duration-150",
  "hover:border-border-strong",
  "focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent",
  "disabled:cursor-not-allowed disabled:opacity-50",
  "aria-[invalid=true]:border-loss aria-[invalid=true]:ring-loss",
].join(" ");

export interface FieldShellProps {
  label?: ReactNode;
  /** Glossary key — adds the dotted explainer to the label. */
  explain?: string;
  /** Muted helper under the field. Hidden while an error is showing. */
  hint?: ReactNode;
  /** Blocking problem. Sets `aria-invalid` and colours the border. */
  error?: string;
  required?: boolean;
  htmlFor: string;
  className?: string;
  children: ReactNode;
}

export function FieldShell({
  label,
  explain,
  hint,
  error,
  required,
  htmlFor,
  className,
  children,
}: FieldShellProps) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label ? (
        <label htmlFor={htmlFor} className="label block">
          {explain ? <Explain term={explain}>{label}</Explain> : label}
          {required ? <span className="ml-0.5 text-loss">*</span> : null}
        </label>
      ) : null}
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="text-xs text-loss">
          {error}
        </p>
      ) : hint ? (
        <p id={`${htmlFor}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface InputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "prefix"> {
  label?: ReactNode;
  explain?: string;
  hint?: ReactNode;
  error?: string;
  /** Fixed text inside the field, e.g. "$" or "shares". */
  prefix?: ReactNode;
  suffix?: ReactNode;
  size?: "sm" | "md" | "lg";
}

const HEIGHTS = { sm: "h-8 text-xs", md: "h-9 text-sm", lg: "h-11 text-base" } as const;

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, explain, hint, error, prefix, suffix, size = "md", className, id, ...rest },
  ref,
) {
  const generated = useId();
  const fieldId = id ?? generated;

  const field = (
    <input
      ref={ref}
      id={fieldId}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
      className={cn(
        FIELD,
        HEIGHTS[size],
        prefix ? "pl-7" : undefined,
        suffix ? "pr-14" : undefined,
        className,
      )}
      {...rest}
    />
  );

  const wrapped =
    prefix || suffix ? (
      <div className="relative">
        {prefix ? (
          <span className="num pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">
            {prefix}
          </span>
        ) : null}
        {field}
        {suffix ? (
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">
            {suffix}
          </span>
        ) : null}
      </div>
    ) : (
      field
    );

  return (
    <FieldShell
      label={label}
      explain={explain}
      hint={hint}
      error={error}
      required={rest.required}
      htmlFor={fieldId}
    >
      {wrapped}
    </FieldShell>
  );
});

export interface NumberInputProps extends Omit<InputProps, "value" | "onChange" | "type"> {
  value: number | null;
  onValueChange: (value: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Decimal places to show when the field is not focused. */
  precision?: number;
}

/**
 * A numeric field that stays a `number | null` all the way through. It uses
 * `inputMode="decimal"` rather than `type="number"` so the browser's spinner
 * and scroll-to-change never silently alter an order quantity.
 */
export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(
  function NumberInput(
    { value, onValueChange, min, max, step, precision, className, ...rest },
    ref,
  ) {
    return (
      <Input
        ref={ref}
        inputMode="decimal"
        autoComplete="off"
        value={value === null || Number.isNaN(value) ? "" : String(value)}
        onChange={(event) => {
          const raw = event.target.value.replace(/[^0-9.\-]/g, "");
          if (raw === "" || raw === "-" || raw === ".") {
            onValueChange(null);
            return;
          }
          const parsed = Number(raw);
          onValueChange(Number.isFinite(parsed) ? parsed : null);
        }}
        onBlur={(event) => {
          if (value !== null && precision !== undefined) {
            onValueChange(Number(value.toFixed(precision)));
          }
          rest.onBlur?.(event);
        }}
        aria-valuemin={min}
        aria-valuemax={max}
        step={step}
        className={cn("num", className)}
        {...rest}
      />
    );
  },
);

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  explain?: string;
  hint?: ReactNode;
  error?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea({ label, explain, hint, error, className, id, rows = 3, ...rest }, ref) {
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
        <textarea
          ref={ref}
          id={fieldId}
          rows={rows}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined
          }
          className={cn(FIELD, "resize-y py-2 text-sm leading-relaxed", className)}
          {...rest}
        />
      </FieldShell>
    );
  },
);
