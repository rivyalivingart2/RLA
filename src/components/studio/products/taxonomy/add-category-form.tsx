"use client";

import { useId } from "react";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { taxonomyLimits } from "@/features/products/doc";
import type { TaxonomyCollection } from "@/features/products/taxonomy";
import { addCategoryAction } from "@/features/products/taxonomy-actions";
import { cn } from "@/lib/utils";
import { SaveAnswer, SaveButton, useSaveForm } from "./save-form";
import { compactInput, languageColumns, languages } from "./taxonomy-parts";

/** A small form under a collection's categories that adds one more. Only the English name is needed. */
export function AddCategoryForm({ collection }: { collection: TaxonomyCollection }) {
  const about = useId();
  const { answer, saving, form } = useSaveForm(addCategoryAction, { reset: true });

  return (
    <form {...form} className="mt-4">
      <input type="hidden" name="collectionId" value={collection.id} />
      <fieldset className="min-w-0">
        <legend className="font-semibold">Add a category to {collection.name.en}</legend>
        <div className={cn("mt-2 grid items-end gap-x-3 gap-y-2", languageColumns, "xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]")}>
          {languages.map(({ key, field, label }) => (
            <Field key={key} label={`Name in ${label}`} required={key === "en"} optionalText="optional" className="gap-1">
              <Input name={`name${field}`} maxLength={taxonomyLimits.name} autoComplete="off" lang={key} aria-describedby={key === "en" ? about : undefined} className={compactInput} />
            </Field>
          ))}
          <SaveButton saving={saving} variant="outline" label={`Add category to ${collection.name.en}`} className="min-w-36 justify-self-start">
            Add category
          </SaveButton>
        </div>
        <p id={about} className="type-caption mt-2">
          It is added at the end of this collection. Its address is made from the English name and stays the same afterwards.
        </p>
      </fieldset>
      <SaveAnswer answer={answer} className="mt-2" />
    </form>
  );
}
