"use client";

import { useId } from "react";
import { counted } from "@/components/studio/format";
import { Checkbox } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { taxonomyLimits } from "@/features/products/doc";
import type { TaxonomyCollection } from "@/features/products/taxonomy";
import { reorderCategoriesAction, saveCollectionAction } from "@/features/products/taxonomy-actions";
import { cn } from "@/lib/utils";
import { AddCategoryForm } from "./add-category-form";
import { CategoryColumnNames, CategoryRow } from "./category-row";
import { MoveButtons, MoveNoteLine } from "./move-buttons";
import { NotSavedYet, SaveAnswer, SaveButton, useSaveForm } from "./save-form";
import { CollectionHeading, compactInput, languageColumns, languages, listHeadingClasses, productsIn, sectionClasses } from "./taxonomy-parts";
import { useReorder, type MoveNote } from "./use-reorder";

/** What a collection's description is for, said once under its three description fields. */
const descriptionNote = "A sentence or two about the collection, shown on its page and on the home page. While it is empty, the website shows its own short text there.";

type CollectionSectionProps = {
  collection: TaxonomyCollection;
  /** Every collection, for a category's "Move to". */
  collections: TaxonomyCollection[];
  first: boolean;
  last: boolean;
  /** What the last move of this collection did. */
  note?: MoveNote;
  onMove: (by: -1 | 1, button: string) => void;
};

/**
 * One collection on the owner's screen: its heading with Move up and Move
 * down, its own fields, its categories in order, and the form that adds a
 * category.
 */
export function CollectionSection({ collection, collections, first, last, note, onMove }: CollectionSectionProps) {
  const heading = useId();
  const listHeading = useId();
  const {
    shown,
    note: listNote,
    move,
    tell,
  } = useReorder(
    collection.categories,
    (category) => category.name.en,
    (ids) => reorderCategoriesAction({ collectionId: collection.id, ids }),
  );

  return (
    <section aria-labelledby={heading} className={sectionClasses}>
      <CollectionHeading collection={collection} headingId={heading} actions={<MoveButtons id={collection.id} name={collection.name.en} first={first} last={last} onMove={onMove} />}>
        {note ? <MoveNoteLine note={note} className="mt-1 block text-(length:--text-small)" /> : null}
      </CollectionHeading>
      <CollectionForm collection={collection} />

      {/* Keyboard focus comes to this heading when a save has moved a category out of the list. */}
      <h3 id={listHeading} tabIndex={-1} className={listHeadingClasses}>
        Categories<span className="sr-only"> in {collection.name.en}</span>
      </h3>
      <p role="status" className="sr-only">
        {listNote.text}
      </p>
      {listNote.text && !listNote.about ? <MoveNoteLine note={listNote} className="mt-1 block text-(length:--text-small)" /> : null}
      {collection.visible ? null : <p className="type-caption mt-1">This collection is hidden, so none of its categories or products show on the website, whatever is ticked below.</p>}
      {shown.length === 0 ? (
        <p className="mt-2 text-muted">No categories yet. Add the first one below.</p>
      ) : (
        <div className="mt-3">
          <CategoryColumnNames />
          <ul className="border-t border-line xl:border-t-0">
            {shown.map((category, index) => (
              <CategoryRow
                key={category.id}
                category={category}
                collection={collection}
                collections={collections}
                first={index === 0}
                last={index === shown.length - 1}
                note={listNote.about === category.id ? listNote : undefined}
                onMove={(by, button) => move(category.id, by, button)}
                onMovedAway={(text) => tell(text, listHeading)}
              />
            ))}
          </ul>
        </div>
      )}
      <AddCategoryForm collection={collection} />
    </section>
  );
}

/** A collection's own fields: its name and description in the three languages, and whether it is shown. */
function CollectionForm({ collection }: { collection: TaxonomyCollection }) {
  const flag = useId();
  const about = useId();
  const products = productsIn(collection);
  const { answer, changed, saving, form, questionWindow } = useSaveForm(saveCollectionAction, {
    // Ask once before a save that takes products off the website.
    ask: (data) =>
      collection.visible && data.get("visible") !== "yes" && products > 0
        ? {
            title: `Hide ${collection.name.en}?`,
            text: `The ${counted(products, "product", "products")} in it will not show on the website until you show it again. Nothing is deleted.`,
            confirm: "Hide the collection",
            cancel: "Keep it on the website",
          }
        : undefined,
  });

  return (
    <form {...form} className="mt-4">
      <input type="hidden" name="id" value={collection.id} />
      <div className={cn("grid gap-x-3 gap-y-3", languageColumns)}>
        {languages.map(({ key, field, label }) => (
          <Field key={key} label={`Name in ${label}`} required={key === "en"} optionalText="optional" className="gap-1">
            <Input name={`name${field}`} defaultValue={collection.name[key] ?? ""} maxLength={taxonomyLimits.name} autoComplete="off" lang={key} className={compactInput} />
          </Field>
        ))}
        {languages.map(({ key, field, label }) => (
          <Field key={key} label={`Description in ${label}`} optionalText="optional" className="gap-1">
            <Textarea
              name={`description${field}`}
              defaultValue={collection.description?.[key] ?? ""}
              rows={2}
              maxLength={taxonomyLimits.description}
              lang={key}
              aria-describedby={about}
              className={cn(compactInput, "min-h-18 grow field-sizing-content")}
            />
          </Field>
        ))}
      </div>
      <p id={about} className="type-caption mt-2">
        {descriptionNote}
      </p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <Checkbox name="visible" value="yes" defaultChecked={collection.visible}>
          Shown on the website
        </Checkbox>
        <span className="flex items-center gap-3">
          {changed ? <NotSavedYet id={flag} /> : null}
          <SaveButton saving={saving} variant={changed ? "primary" : "outline"} label={`Save ${collection.name.en}`} describedBy={changed ? flag : undefined} className="min-w-21" />
        </span>
      </div>
      <SaveAnswer answer={answer} className="mt-2" />
      {questionWindow}
    </form>
  );
}
