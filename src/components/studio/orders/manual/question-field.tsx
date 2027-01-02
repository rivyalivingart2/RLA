import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { answerName, numberRange, orderLimits } from "@/features/orders/schema";
import type { CatalogueField } from "@/features/products/types";
import { questionLabel } from "./manual-doc";

type QuestionFieldProps = {
  field: CatalogueField;
  custom: boolean;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  required: boolean;
};

/** One question about the piece. A choice is always a list with an empty first line, because it may be left open and taken back. */
export function QuestionField({ field, custom, value, onChange, error, required }: QuestionFieldProps) {
  const control = { name: answerName(field.key), value, onChange: (event: { target: { value: string } }) => onChange(event.target.value) };
  const longest = field.maxLength ?? orderLimits.answer;
  const { min, max } = numberRange(field);
  return (
    <Field label={questionLabel(field, custom)} hint={field.type === "number" ? `A whole number from ${min} to ${max.toLocaleString("en-IN")}.` : undefined} error={error} required={required} optionalText={custom ? "optional" : undefined}>
      {field.type === "select" ? (
        <Select {...control}>
          <option value="">Not known yet</option>
          {field.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label.en}
            </option>
          ))}
        </Select>
      ) : field.type === "number" ? (
        <Input {...control} inputMode="numeric" maxLength={9} autoComplete="off" className="max-w-40" />
      ) : longest > orderLimits.answer ? (
        <Textarea {...control} rows={3} maxLength={longest} />
      ) : (
        <Input {...control} maxLength={longest} autoComplete="off" />
      )}
    </Field>
  );
}
