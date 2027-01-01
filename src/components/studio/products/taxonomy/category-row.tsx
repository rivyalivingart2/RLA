"use client";

import { useId } from "react";
import { counted } from "@/components/studio/format";
import { Checkbox } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { taxonomyLimits } from "@/features/products/doc";
import type { TaxonomyCategory, TaxonomyCollection } from "@/features/products/taxonomy";
import { saveCategoryAction } from "@/features/products/taxonomy-actions";
import { cn } from "@/lib/utils";
import { MoveButtons, MoveNoteLine } from "./move-buttons";
import { NotSavedYet, SaveAnswer, SaveButton, useSaveForm } from "./save-form";
import { categoryAddress, compactInput, compactSelect, languageColumns, languages, ShownLabel } from "./taxonomy-parts";
import type { MoveNote } from "./use-reorder";

/** A category's fields side by side, where the screen is wide enough for a row to be one line. The column names above the rows use the same columns. */
const wideColumns =
  "xl:gap-x-2 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_10rem_6rem_11.5rem] 2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_13rem_6rem_11.5rem]";

/** The names of the columns, shown once above the rows on a wide screen. A screen reader gets each field's own label instead. */
export function CategoryColumnNames() {
  return (
    <div aria-hidden="true" className={cn("hidden border-b border-line-strong pb-2 text-(length:--text-small) font-semibold text-muted xl:grid", wideColumns)}>
      <span>Name in English</span>
      <span>Name in Hindi</span>
      <span>Name in Gujarati</span>
      <span>Move to</span>
      <span>Website</span>
    </div>
  );
}

type CategoryRowProps = {
  category: TaxonomyCategory;
  /** The collection the category is in. */
  collection: TaxonomyCollection;
  /** Every collection, for "Move to". */
  collections: TaxonomyCollection[];
  first: boolean;
  last: boolean;
  /** What the last move of this category did. */
  note?: MoveNote;
  onMove: (by: -1 | 1, button: string) => void;
  /** Called with a sentence to show once a save has put the category in another collection. */
  onMovedAway: (text: string) => void;
};

/**
 * One category as a row of its list: its name in the three languages, the
 * collection it could move to, whether it is shown, Save, and Move up and
 * Move down. Under it, how many products it holds and its address.
 */
export function CategoryRow({ category, collection, collections, first, last, note, onMove, onMovedAway }: CategoryRowProps) {
  const name = category.name.en;
  const flag = useId();
  const { answer, changed, saving, form, questionWindow } = useSaveForm(saveCategoryAction, {
    // Ask once before a save that takes products off the website.
    ask: (data) => {
      const to = collections.find((item) => item.id === data.get("collectionId")) ?? collection;
      const shownNow = collection.visible && category.visible;
      const shownAfter = to.visible && data.get("visible") === "yes";
      if (!shownNow || shownAfter || category.productCount === 0) return undefined;
      const products = counted(category.productCount, "product", "products");
      if (!to.visible) {
        return {
          title: `Move ${name} to ${to.name.en}?`,
          text: `${to.name.en} is hidden, so the ${products} in ${name} will not show on the website.`,
          confirm: "Move the category",
          cancel: "Keep it where it is",
        };
      }
      return {
        title: `Hide ${name}?`,
        text: `The ${products} in it will not show on the website until you show it again. Nothing is deleted.`,
        confirm: "Hide the category",
        cancel: "Keep it on the website",
      };
    },
    done: (data) => {
      const to = collections.find((item) => item.id === data.get("collectionId"));
      if (to && to.id !== collection.id) onMovedAway(`${String(data.get("nameEn") ?? "").trim() || name} is now in ${to.name.en}, at the end of its list.`);
    },
  });

  return (
    <li className="border-b border-line py-2.5 xl:py-2">
      <form {...form}>
        <input type="hidden" name="id" value={category.id} />
        <div role="group" aria-label={name} className={cn("grid grid-cols-2 items-end gap-x-3 gap-y-2 xl:items-center xl:gap-y-1", languageColumns, wideColumns)}>
          {/* The page's note says a Hindi or Gujarati name may be left empty, so these labels stay short enough for half a phone's width. */}
          {languages.map(({ key, field, label }) => (
            <Field key={key} label={`Name in ${label}`} required={key === "en"} className={cn("gap-1 xl:[&>label]:sr-only", key === "en" && "col-span-2 md:col-span-1")}>
              <Input name={`name${field}`} defaultValue={category.name[key] ?? ""} maxLength={taxonomyLimits.name} autoComplete="off" lang={key} className={compactInput} />
            </Field>
          ))}
          <Field label="Move to" className="gap-1 xl:[&>label]:sr-only">
            <Select name="collectionId" defaultValue={collection.id} className={compactSelect}>
              <option value={collection.id}>Stays here</option>
              {collections
                .filter((item) => item.id !== collection.id)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {`${item.name.en}${item.visible ? "" : " (hidden)"}`}
                  </option>
                ))}
            </Select>
          </Field>
          <Checkbox name="visible" value="yes" defaultChecked={category.visible}>
            Shown<span className="xl:sr-only"> on the website</span>
          </Checkbox>
          <div className="col-span-2 flex items-center justify-between gap-2 md:col-span-1 md:justify-end">
            <SaveButton saving={saving} variant={changed ? "primary" : "outline"} label={`Save ${name}`} describedBy={changed ? flag : undefined} className="min-w-21" />
            <MoveButtons id={category.id} name={name} first={first} last={last} compact onMove={onMove} />
          </div>
          <div className="col-span-full">
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-(length:--text-small) text-muted">
              <span>{counted(category.productCount, "product", "products")}</span>
              <span className="wrap-anywhere">Address: {categoryAddress(category.slug)}</span>
              {/* The tick box shows what is being edited; this says what is saved, so a hidden category is easy to spot in the list. */}
              {category.visible ? null : <ShownLabel visible={false} />}
              {changed ? <NotSavedYet id={flag} /> : null}
              {note ? <MoveNoteLine note={note} /> : null}
            </p>
            <SaveAnswer answer={answer} className="mt-2" />
          </div>
        </div>
        {questionWindow}
      </form>
    </li>
  );
}
