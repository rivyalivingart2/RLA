"use client";

import { Plus } from "lucide-react";
import { memo, useId, useRef, useState, type ReactNode } from "react";
import { Hint, NumberField, Section } from "@/components/studio/editor/editor-parts";
import { TextField, Translations } from "@/components/studio/editor/localized-field";
import { Sortable } from "@/components/studio/sortable";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";
import { docLimits } from "@/features/products/doc";
import { newUid, problemsOfRow, temporaryId, type VariantRow } from "./editor-doc";
import { putIn, RemoveButton, RemovedNote, useRemoved } from "./list-parts";

type VariantsEditorProps = {
  /** The id of the part's heading. */
  id: string;
  variants: VariantRow[];
  onChange: (variants: VariantRow[]) => void;
  /** The problems to point out at their fields, in the words of the checklist. */
  shown: string[];
};

/** What a variant is called on its buttons and in what a screen reader hears. */
const nameOf = (variant: VariantRow, index: number) => (variant.name.en.trim() ? `the variant ${variant.name.en.trim()}` : `variant ${index + 1}`);

const sameEntry = "Two variants are the same entry. Remove one of them and add it again.";

/** The fourth part: the sizes or options a visitor chooses from when ordering. Add, remove, reorder. Drawn again only when the variants or what is said about them change. */
export const VariantsEditor = memo(function VariantsEditor({ id, variants, onChange, shown }: VariantsEditorProps) {
  const { removed, back, remember, takeBack, undoButton } = useRemoved<VariantRow>();
  /** The variant that was just added, whose name field takes keyboard focus. */
  const [added, setAdded] = useState<string | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const full = variants.length >= docLimits.variants;

  const change = (index: number, patch: Partial<VariantRow>) => onChange(variants.map((variant, place) => (place === index ? { ...variant, ...patch } : variant)));
  const add = () => {
    const uid = newUid();
    onChange([...variants, { uid, id: temporaryId(), name: { en: "" }, priceInr: null, active: true }]);
    setAdded(uid);
  };
  const remove = (index: number) => {
    const variant = variants[index];
    onChange(variants.filter((_, place) => place !== index));
    remember(variant, index, nameOf(variant, index));
  };
  const undo = () => {
    const last = takeBack();
    if (!last) return;
    onChange(putIn(variants, last.index, last.item));
    requestAnimationFrame(() => addButton.current?.focus());
  };

  return (
    <Section id={id} title="Variants" note="Sizes or options a visitor chooses from when ordering, such as Small and Large. A product with no variants is ordered as it is.">
      {shown.includes(sameEntry) ? <Hint tone="warning">{sameEntry}</Hint> : null}
      {variants.length > 0 ? (
        <Sortable items={variants} idOf={(variant) => variant.uid} nameOf={nameOf} onReorder={onChange} label="Variants, in the order visitors see them" className="flex flex-col gap-3">
          {(variant, index, controls) => (
            <VariantCard
              variant={variant}
              index={index}
              controls={controls}
              problems={problemsOfRow(shown, "Variant", index)}
              autoFocus={variant.uid === added}
              onChange={(patch) => change(index, patch)}
              onRemove={() => remove(index)}
            />
          )}
        </Sortable>
      ) : (
        <Hint>This product has no variants.</Hint>
      )}
      <RemovedNote removed={removed} back={back} onUndo={undo} buttonRef={undoButton} />
      {full ? (
        <Hint>A product may have up to {docLimits.variants} variants.</Hint>
      ) : (
        <Button ref={addButton} variant="outline" size="sm" className="min-h-11 self-start" onClick={add}>
          <Plus aria-hidden="true" />
          Add a variant
        </Button>
      )}
    </Section>
  );
});

type VariantCardProps = {
  variant: VariantRow;
  index: number;
  /** The drag handle and the move buttons, from the sortable list. */
  controls: ReactNode;
  problems: string[];
  autoFocus: boolean;
  onChange: (patch: Partial<VariantRow>) => void;
  onRemove: () => void;
};

/** One variant: its name in three languages, its price and whether it is offered. */
function VariantCard({ variant, index, controls, problems, autoFocus, onChange, onRemove }: VariantCardProps) {
  const title = useId();
  return (
    <div role="group" aria-labelledby={title} className="card p-4">
      <div className="flex flex-wrap items-center gap-x-2">
        <p id={title} className="mr-auto font-semibold">
          Variant {index + 1}
        </p>
        {controls}
        <RemoveButton name={nameOf(variant, index)} onClick={onRemove} />
      </div>
      <div className="mt-2 flex flex-col gap-4">
        {/* Side by side from a tablet up. Both hints are one line there, so the two fields stand level. */}
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_16rem]">
          <TextField
            label="Name"
            hint="As visitors read it, such as Large."
            error={problems.find((problem) => problem.endsWith("needs an English name."))}
            value={variant.name.en}
            onChange={(en) => onChange({ name: { ...variant.name, en } })}
            max={docLimits.variantName}
            autoFocus={autoFocus}
            required
          />
          <NumberField
            label="Price in rupees"
            hint="Leave empty for the product's price."
            error={problems.find((problem) => problem.includes("the price must be"))}
            value={variant.priceInr}
            onChange={(priceInr) => onChange({ priceInr })}
            min={1}
            max={docLimits.priceInr}
            sign="₹"
          />
        </div>
        <Checkbox checked={variant.active} onChange={(event) => onChange({ active: event.target.checked })}>
          Offered on the website
          <span className="type-caption block">Untick to keep the variant here without offering it.</span>
        </Checkbox>
        <Translations items={[{ label: "Name", text: variant.name, onChange: (name) => onChange({ name }), max: docLimits.variantName }]} />
      </div>
    </div>
  );
}
