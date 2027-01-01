"use client";

import { ChevronRight } from "lucide-react";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import type { LocalizedText } from "@/db/schema";
import { cn } from "@/lib/utils";

/** The languages a text is translated into, beside English. */
const translations = [
  { key: "hi", name: "Hindi" },
  { key: "gu", name: "Gujarati" },
] as const;

type TextFieldProps = {
  label: string;
  hint?: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
  /** The most characters the server takes. */
  max: number;
  /** For text of more than a line: how many rows the box starts with. */
  rows?: number;
  required?: boolean;
  /** Adds "(optional)" to the label. */
  optional?: boolean;
  /** The language of what is typed, for a translation: "hi" or "gu". */
  lang?: string;
  autoFocus?: boolean;
  className?: string;
};

/** One text of the product with its label, hint and error: a line, or a block when `rows` is given. */
export function TextField({ label, hint, error, value, onChange, max, rows, required, optional, lang, autoFocus, className }: TextFieldProps) {
  return (
    <Field label={label} hint={hint} error={error} required={required} optionalText={optional ? "optional" : undefined} className={className}>
      {rows ? (
        <>
          <Textarea rows={rows} value={value} onChange={(event) => onChange(event.target.value)} maxLength={max} lang={lang} autoFocus={autoFocus} />
          {/* Only for the eye: a screen reader is told the limit by the browser when it is reached. */}
          <p aria-hidden="true" className={cn("type-caption -mt-1 text-right tabular-nums", value.length >= max && "text-warning")}>
            {value.length.toLocaleString("en-IN")} of {max.toLocaleString("en-IN")}
          </p>
        </>
      ) : (
        <Input value={value} onChange={(event) => onChange(event.target.value)} maxLength={max} lang={lang} autoFocus={autoFocus} autoComplete="off" />
      )}
    </Field>
  );
}

/** One English text and where its translations go. */
export type Translated = {
  /** What the text is, as in "Name in Hindi". */
  label: string;
  text: LocalizedText;
  onChange: (text: LocalizedText) => void;
  max: number;
  rows?: number;
};

/**
 * The part that opens under a group of English texts and holds the Hindi and
 * the Gujarati of each. A text with no translation is shown to visitors in
 * English, so every field here may stay empty.
 */
export function Translations({ items, className }: { items: Translated[]; className?: string }) {
  const written = items.reduce((total, item) => total + (item.text.hi?.trim() ? 1 : 0) + (item.text.gu?.trim() ? 1 : 0), 0);
  return (
    <details className={cn("group @container rounded-(--radius-card) border border-line", className)}>
      <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-2 rounded-(--radius-card) px-3 py-2 text-(length:--text-small) [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-accent transition-transform duration-(--duration-micro) group-open:rotate-90" />
        <span className="font-semibold">Hindi and Gujarati</span>
        <span className="text-muted">
          {written} of {items.length * 2} written
        </span>
      </summary>
      <div className="grid gap-4 border-t border-line p-3 @lg:grid-cols-2">
        {items.map((item, index) =>
          translations.map((language) => (
            <TextField
              key={`${index} ${language.key}`}
              label={`${item.label} in ${language.name}`}
              lang={language.key}
              value={item.text[language.key] ?? ""}
              onChange={(value) => item.onChange({ ...item.text, [language.key]: value })}
              max={item.max}
              rows={item.rows}
              optional
            />
          )),
        )}
      </div>
    </details>
  );
}
