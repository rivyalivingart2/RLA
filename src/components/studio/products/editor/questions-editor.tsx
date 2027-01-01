"use client";

import { Plus } from "lucide-react";
import { memo, useRef, useState } from "react";
import { Hint, Section } from "@/components/studio/editor/editor-parts";
import { Sortable } from "@/components/studio/sortable";
import { Button } from "@/components/ui/button";
import { docLimits, fieldKeyFor } from "@/features/products/doc";
import { followLinks, newUid, problemsOfQuestion, type FieldRow } from "./editor-doc";
import { putIn, RemovedNote, useRemoved } from "./list-parts";
import { nameOfQuestion, QuestionCard } from "./question-card";

/** A short name, set apart from the sentence around it. */
function Name({ children }: { children: string }) {
  return <span className="font-semibold text-foreground">{children}</span>;
}

type QuestionsEditorProps = {
  /** The id of the part's heading. */
  id: string;
  fields: FieldRow[];
  onChange: (fields: FieldRow[]) => void;
  /** The problems to point out at their fields, in the words of the checklist. */
  shown: string[];
  /** Everything the checklist has, pointed out or not, for the count on a closed question. */
  missing: string[];
  /** True once the owner has asked to publish, when what is merely not filled in yet is pointed out too. */
  asked: boolean;
};

/**
 * The sixth part: what a visitor is asked when ordering this product, after
 * the fixed questions of the order form. Add, remove, reorder.
 *
 * Three short names are special (see `src/features/orders/schema.ts`): the
 * Number question named `quantity` sets the order's quantity, and questions
 * named `city` or `timing` are left out of the form, because its delivery
 * step asks for the address and the date already.
 *
 * Drawn again only when the questions or what is said about them change.
 */
export const QuestionsEditor = memo(function QuestionsEditor({ id, fields, onChange, shown, missing, asked }: QuestionsEditorProps) {
  const { removed, back, remember, takeBack, undoButton } = useRemoved<FieldRow>();
  /** The question that was just added, which opens with keyboard focus on its wording. */
  const [added, setAdded] = useState<string | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);

  /** Every change goes through here, so each "ask only when" keeps up with the question and the choice it points at. */
  const commit = (next: FieldRow[]) => onChange(followLinks(next));

  const add = () => {
    const uid = newUid();
    const key = fieldKeyFor("", fields.map((field) => field.key));
    commit([...fields, { uid, fresh: true, key, type: "text", label: { en: "" }, options: [], required: false }]);
    setAdded(uid);
  };
  const remove = (index: number) => {
    const field = fields[index];
    commit(fields.filter((_, place) => place !== index));
    remember(field, index, nameOfQuestion(field, index));
  };
  const undo = () => {
    const last = takeBack();
    if (!last) return;
    commit(putIn(fields, last.index, last.item));
    requestAnimationFrame(() => addButton.current?.focus());
  };

  /**
   * What to point out at one question. Two choices with nothing written yet
   * count as "the same choice twice", which is not worth saying while the
   * checklist is still waiting for their text.
   */
  const problemsOf = (field: FieldRow, index: number) => {
    const blank = field.options.some((option) => !option.label.en.trim());
    return problemsOfQuestion(shown, field, index).filter((problem) => asked || !blank || !problem.endsWith("has the same choice twice."));
  };

  return (
    <Section
      id={id}
      title="Order questions"
      note={
        <>
          What a visitor is asked when ordering this product, after the order form&apos;s own questions. Three short names are special: a Number question named <Name>quantity</Name> sets how many pieces are ordered, and questions named <Name>city</Name> or{" "}
          <Name>timing</Name> are not asked, because the delivery step of the order form already asks for the address and the date.
        </>
      }
    >
      {fields.length > 0 ? (
        <Sortable items={fields} idOf={(field) => field.uid} nameOf={nameOfQuestion} onReorder={commit} label="Order questions, in the order visitors are asked" className="flex flex-col gap-3">
          {(field, index, controls) => (
            <QuestionCard
              field={field}
              index={index}
              earlier={fields.slice(0, index)}
              taken={fields.filter((other) => other.uid !== field.uid).map((other) => other.key)}
              problems={problemsOf(field, index)}
              todo={problemsOfQuestion(missing, field, index).length}
              controls={controls}
              isNew={field.uid === added}
              onChange={(next) => commit(fields.map((other) => (other.uid === field.uid ? next : other)))}
              onRemove={() => remove(index)}
            />
          )}
        </Sortable>
      ) : (
        <Hint>This product asks nothing of its own.</Hint>
      )}
      <RemovedNote removed={removed} back={back} onUndo={undo} buttonRef={undoButton} />
      {fields.length >= docLimits.fields ? (
        <Hint>A product may have up to {docLimits.fields} order questions.</Hint>
      ) : (
        <Button ref={addButton} variant="outline" size="sm" className="min-h-11 self-start" onClick={add}>
          <Plus aria-hidden="true" />
          Add a question
        </Button>
      )}
    </Section>
  );
});
