"use client";

import { createContext, useContext, useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type FieldState = {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
  required: boolean;
};

const FieldContext = createContext<FieldState | null>(null);

/** What an Input, Textarea or Select inside a Field needs to connect itself to the label, hint and error. */
export function useFieldControl() {
  const field = useContext(FieldContext);
  if (!field) return {};
  return {
    id: field.id,
    "aria-describedby": field.describedBy,
    "aria-invalid": field.invalid || undefined,
    required: field.required || undefined,
  };
}

type FieldProps = {
  label: string;
  /** Extra help under the label, shown before the visitor types. */
  hint?: string;
  /** What is wrong and how to fix it. Shown in place of nothing; the hint stays. */
  error?: string;
  required?: boolean;
  /** Text added to the label of a field that may be left empty, for example "optional". */
  optionalText?: string;
  className?: string;
  children: ReactNode;
};

/**
 * A form field: label, the control, an optional hint and an error message,
 * connected so a screen reader reads them together.
 *
 *   <Field label="Your name" error={errors.name} required>
 *     <Input name="name" autoComplete="name" />
 *   </Field>
 */
export function Field({ label, hint, error, required = false, optionalText, className, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <FieldContext.Provider value={{ id, describedBy, invalid: Boolean(error), required }}>
      <div className={cn("flex flex-col gap-2", className)}>
        <label htmlFor={id} className="text-(length:--text-small) font-semibold text-foreground">
          {label}
          {!required && optionalText ? <span className="font-normal text-muted"> ({optionalText})</span> : null}
        </label>
        {hint ? (
          <p id={hintId} className="type-caption -mt-1">
            {hint}
          </p>
        ) : null}
        {children}
        {error ? (
          <p id={errorId} className="text-(length:--text-small) text-error">
            {error}
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  );
}
