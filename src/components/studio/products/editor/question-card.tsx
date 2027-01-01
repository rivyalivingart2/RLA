"use client";

import { ChevronDown, Plus } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { Hint, NumberField, smallButton } from "@/components/studio/editor/editor-parts";
import { TextField, Translations, type Translated } from "@/components/studio/editor/localized-field";
import { counted } from "@/components/studio/format";
import { Sortable } from "@/components/studio/sortable";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/input";
import type { FieldType } from "@/db/schema";
import { coveredByForm, orderLimits } from "@/features/orders/schema";
import { docLimits, fieldKeyFor } from "@/features/products/doc";
import { cn } from "@/lib/utils";
import { newUid, type FieldRow, type OptionRow } from "./editor-doc";
import { putIn, RemoveButton, RemovedNote, useRemoved } from "./list-parts";

/** The kinds of question, in the words of the editor. */
const typeNames: Record<FieldType, string> = { text: "Text", select: "Choice", number: "Number" };

/** What a question is called on its buttons and in what a screen reader hears: its wording, cut short, or its place. */
export function nameOfQuestion(field: FieldRow, index: number): string {
  const label = field.label.en.trim();
  if (!label) return `question ${index + 1}`;
  return `the question "${label.length > 60 ? `${label.slice(0, 57)}…` : label}"`;
}

/** What may be typed as a short name: small letters, numbers and underscores, starting with a letter, 40 at most. */
const asKey = (typed: string) =>
  typed
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^[^a-z]+/, "")
    .slice(0, 40);

/** A new choice with nothing written yet. Its short name follows its text until the short name is typed by hand. */
const blankChoice = (): OptionRow => ({ uid: newUid(), linked: true, value: "", label: { en: "" } });

/** The facts of a question in one line, for when it is closed. */
function summaryOf(field: FieldRow): string {
  const facts = [typeNames[field.type]];
  if (field.type === "select") facts.push(counted(field.options.length, "choice", "choices"));
  facts.push(field.required ? "must be answered" : "may be left empty");
  if (field.visibleWhen) facts.push("asked only after a certain answer");
  return facts.join(", ");
}

/**
 * What is special about a question's short name, if anything. The order form
 * leaves out the questions named in `coveredByForm`, and takes the order's
 * quantity from the Number question named "quantity": see
 * `src/features/orders/schema.ts`.
 */
function specialNote(field: FieldRow): string | undefined {
  if (coveredByForm.has(field.key)) return "Visitors are not asked this question: the delivery step of the order form already asks for the address and the date.";
  if (field.key !== "quantity") return undefined;
  return field.type === "number" ? "This question sets how many pieces are ordered. An order holds 1 to 500 pieces." : "Only a Number question named quantity sets how many pieces are ordered.";
}

type QuestionCardProps = {
  field: FieldRow;
  index: number;
  /** The questions before this one. Those with choices can decide whether this one is asked. */
  earlier: FieldRow[];
  /** The short names of the other questions, which a new question's own must differ from. */
  taken: string[];
  /** The problems to point out now, in the words of the checklist. */
  problems: string[];
  /** How many things the checklist has for this question. */
  todo: number;
  /** The drag handle and the move buttons, from the sortable list. */
  controls: ReactNode;
  /** True for a question that was just added: it opens with keyboard focus on its wording. */
  isNew: boolean;
  onChange: (field: FieldRow) => void;
  onRemove: () => void;
};

/**
 * One question of the order form. Closed, it is a line saying what it asks;
 * "Edit" opens its wording, kind, limits, choices, "ask only when" and
 * translations.
 */
export function QuestionCard({ field, index, earlier, taken, problems, todo, controls, isNew, onChange, onRemove }: QuestionCardProps) {
  const title = useId();
  const panel = useId();
  const [open, setOpen] = useState(isNew);
  const set = (patch: Partial<FieldRow>) => onChange({ ...field, ...patch });
  const has = (words: string) => problems.find((problem) => problem.includes(words));
  const special = specialNote(field);
  const label = field.label.en.trim();

  const translated: Translated[] = [
    { label: "Question", text: field.label, onChange: (next) => set({ label: next }), max: docLimits.questionLabel },
    { label: "Hint", text: field.hint ?? { en: "" }, onChange: (hint) => set({ hint }), max: docLimits.hint },
    ...(field.type === "select"
      ? field.options.map(
          (option, place): Translated => ({
            label: `Choice ${place + 1}`,
            text: option.label,
            onChange: (next) => set({ options: field.options.map((candidate) => (candidate.uid === option.uid ? { ...candidate, label: next } : candidate)) }),
            max: docLimits.optionLabel,
          }),
        )
      : []),
  ];

  return (
    <div role="group" aria-labelledby={title} className="card p-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
          <p id={title} className="font-semibold wrap-anywhere">
            {index + 1}. {label || "New question"}
          </p>
          <p className="type-caption">{summaryOf(field)}</p>
          {special ? <Hint className="mt-1">{special}</Hint> : null}
          {open ? null : problems.map((problem, place) => (
            <Hint key={place} tone="error" className="mt-1">
              {problem}
            </Hint>
          ))}
          {!open && problems.length === 0 && todo > 0 ? <Hint tone="warning" className="mt-1">{counted(todo, "thing", "things")} to do before publishing.</Hint> : null}
        </div>
        {controls}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? panel : undefined}
          aria-label={`${open ? "Close" : "Edit"} ${nameOfQuestion(field, index)}`}
          onClick={() => setOpen(!open)}
          className={smallButton("ghost")}
        >
          {open ? "Close" : "Edit"}
          <ChevronDown aria-hidden="true" className={cn("transition-transform duration-(--duration-micro)", open && "rotate-180")} />
        </button>
        <RemoveButton name={nameOfQuestion(field, index)} onClick={onRemove} />
      </div>

      {open ? (
        <div id={panel} className="mt-4 flex flex-col gap-4 border-t border-line pt-4">
          <TextField
            label="Question"
            hint="As visitors read it."
            error={has("needs its wording in English")}
            value={field.label.en}
            onChange={(en) => set({ label: { ...field.label, en }, ...(field.fresh ? { key: fieldKeyFor(en, taken) } : {}) })}
            max={docLimits.questionLabel}
            autoFocus={isNew}
            required
          />
          <TextField
            label="Hint"
            hint="A line of help shown with the question."
            value={field.hint?.en ?? ""}
            onChange={(en) => set({ hint: { ...(field.hint ?? {}), en } })}
            max={docLimits.hint}
            optional
          />
          <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
            <Field label="Kind of answer">
              <Select
                value={field.type}
                onChange={(event) => {
                  const type = event.target.value === "select" ? "select" : event.target.value === "number" ? "number" : "text";
                  set({ type, ...(type === "select" && field.options.length === 0 ? { options: [blankChoice(), blankChoice()] } : {}) });
                }}
              >
                <option value="text">Text: the visitor writes</option>
                <option value="select">Choice: the visitor picks one</option>
                <option value="number">Number</option>
              </Select>
            </Field>
            <Checkbox checked={field.required} onChange={(event) => set({ required: event.target.checked })}>
              Must be answered
            </Checkbox>
          </div>

          {field.type === "text" ? (
            <NumberField
              label="Longest answer, in characters"
              hint={`Leave empty for ${orderLimits.answer}.`}
              value={field.maxLength ?? null}
              onChange={(value) => set({ maxLength: value ?? undefined })}
              min={1}
              max={docLimits.answerLength}
            />
          ) : null}

          {field.type === "number" ? (
            <div className="flex flex-col gap-2">
              <div className="grid gap-4 sm:grid-cols-2">
                <NumberField label="Smallest number" hint="Leave empty for 1." value={field.min ?? null} onChange={(value) => set({ min: value ?? undefined })} max={docLimits.answerNumber} />
                <NumberField label="Largest number" hint="Leave empty for 500." value={field.max ?? null} onChange={(value) => set({ max: value ?? undefined })} max={docLimits.answerNumber} />
              </div>
              {[has("the smallest number is larger"), has("sets how many pieces are ordered")].map((problem) =>
                problem ? (
                  <Hint key={problem} tone="error">
                    {problem}
                  </Hint>
                ) : null,
              )}
            </div>
          ) : null}

          {field.type === "select" ? (
            <ChoicesEditor
              options={field.options}
              onChange={(options) => set({ options })}
              problems={[has("needs at least two choices"), has("has a choice with no English text"), has("has the same choice twice")].filter((problem) => problem !== undefined)}
            />
          ) : null}

          <ConditionFields field={field} earlier={earlier} problem={has("is asked only after a certain answer")} onChange={set} />

          <div className="flex flex-col gap-2">
            <TextField
              label="Short name"
              hint="The answer is kept under this name. Small letters, numbers and underscores, starting with a letter."
              error={has("needs a short name") ?? has("Two questions share the short name")}
              value={field.key}
              onChange={(typed) => set({ key: asKey(typed), fresh: false })}
              max={40}
              className="sm:max-w-80"
              required
            />
            {field.fresh ? <Hint>It follows the wording of a new question until you type one yourself.</Hint> : null}
          </div>

          <Translations items={translated} />
        </div>
      ) : null}
    </div>
  );
}

type ChoicesEditorProps = { options: OptionRow[]; onChange: (options: OptionRow[]) => void; problems: string[] };

/** What a choice is called on its buttons and in what a screen reader hears. */
const nameOfChoice = (option: OptionRow, index: number) => (option.label.en.trim() ? `the choice "${option.label.en.trim().slice(0, 60)}"` : `choice ${index + 1}`);

/** The choices of a Choice question: the text visitors pick, and a short name. Add, remove, reorder. */
function ChoicesEditor({ options, onChange, problems }: ChoicesEditorProps) {
  const { removed, back, remember, takeBack, undoButton } = useRemoved<OptionRow>();
  const [added, setAdded] = useState<string | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const heading = useId();

  const change = (index: number, patch: Partial<OptionRow>) => onChange(options.map((option, place) => (place === index ? { ...option, ...patch } : option)));
  const add = () => {
    const choice = blankChoice();
    onChange([...options, choice]);
    setAdded(choice.uid);
  };
  const remove = (index: number) => {
    const option = options[index];
    onChange(options.filter((_, place) => place !== index));
    remember(option, index, nameOfChoice(option, index));
  };
  const undo = () => {
    const last = takeBack();
    if (!last) return;
    onChange(putIn(options, last.index, last.item));
    requestAnimationFrame(() => addButton.current?.focus());
  };

  return (
    <div role="group" aria-labelledby={heading} className="flex flex-col gap-3">
      <div>
        <p id={heading} className="text-(length:--text-small) font-semibold">
          Choices
        </p>
        <Hint>Visitors pick one. A choice also has a short name, which &quot;Ask only when&quot; goes by and visitors never see. It follows the text of a new choice.</Hint>
      </div>
      {options.length > 0 ? (
        <Sortable items={options} idOf={(option) => option.uid} nameOf={nameOfChoice} onReorder={onChange} label="Choices, in the order visitors see them" className="flex flex-col gap-2">
          {(option, index, controls) => (
            <div role="group" aria-label={`Choice ${index + 1}`} className="rounded-(--radius-card) border border-line p-3">
              <div className="flex flex-wrap items-center gap-x-2">
                <p className="mr-auto text-(length:--text-small) font-semibold">Choice {index + 1}</p>
                {controls}
                <RemoveButton name={nameOfChoice(option, index)} onClick={() => remove(index)} />
              </div>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <TextField
                  label="Text"
                  value={option.label.en}
                  onChange={(en) => change(index, { label: { ...option.label, en }, ...(option.linked ? { value: en } : {}) })}
                  max={docLimits.optionLabel}
                  autoFocus={option.uid === added}
                  required
                />
                <TextField label="Short name" value={option.value} onChange={(value) => change(index, { value, linked: false })} max={docLimits.optionLabel} required />
              </div>
            </div>
          )}
        </Sortable>
      ) : null}
      {problems.map((problem) => (
        <Hint key={problem} tone="error">
          {problem}
        </Hint>
      ))}
      <RemovedNote removed={removed} back={back} onUndo={undo} buttonRef={undoButton} />
      {options.length >= docLimits.options ? (
        <Hint>A question may have up to {docLimits.options} choices.</Hint>
      ) : (
        <Button ref={addButton} variant="outline" size="sm" className="min-h-11 self-start" onClick={add}>
          <Plus aria-hidden="true" />
          Add a choice
        </Button>
      )}
    </div>
  );
}

type ConditionFieldsProps = {
  field: FieldRow;
  earlier: FieldRow[];
  /** What the checklist says about this question's condition, when it does not hold. */
  problem: string | undefined;
  onChange: (patch: Partial<FieldRow>) => void;
};

/**
 * "Ask only when": always, or only when an earlier Choice question has a
 * certain answer. The two are joined by their rows (`link`), so renaming the
 * question or the choice afterwards does not break the condition.
 */
function ConditionFields({ field, earlier, problem, onChange }: ConditionFieldsProps) {
  const condition = field.visibleWhen;
  const candidates = earlier.filter((candidate) => candidate.type === "select" && candidate.key !== "");
  const source = condition ? (candidates.find((candidate) => candidate.uid === field.link?.question) ?? candidates.find((candidate) => candidate.key === condition.field)) : undefined;
  const answers = source ? source.options.filter((option) => option.value !== "") : [];
  const answer = condition ? (answers.find((option) => option.uid === field.link?.option && option.value === condition.value) ?? answers.find((option) => option.value === condition.value)) : undefined;

  if (!condition && candidates.length === 0) {
    return (
      <div>
        <p className="text-(length:--text-small) font-semibold">Ask only when</p>
        <Hint>This question is always asked. To ask it only after a certain answer, put a Choice question before it.</Hint>
      </div>
    );
  }

  const choose = (uid: string) => {
    const next = candidates.find((candidate) => candidate.uid === uid);
    if (!next) {
      onChange({ visibleWhen: undefined, link: undefined });
      return;
    }
    const first = next.options.find((option) => option.value !== "");
    onChange({ visibleWhen: { field: next.key, value: first?.value ?? "" }, link: { question: next.uid, ...(first ? { option: first.uid } : {}) } });
  };

  return (
    <div className="flex flex-col gap-2">
      {/* The two lists read as one sentence, so they stand level. */}
      <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
        <Field label="Ask only when" hint="Always, or only after a certain answer to an earlier Choice question.">
          <Select value={source ? source.uid : condition ? "gone" : ""} onChange={(event) => choose(event.target.value)}>
            <option value="">Always ask</option>
            {candidates.map((candidate) => (
              <option key={candidate.uid} value={candidate.uid}>
                {earlier.indexOf(candidate) + 1}. {candidate.label.en.trim() || "A question with no wording yet"}
              </option>
            ))}
            {condition && !source ? (
              <option value="gone" disabled>
                A question that is not available here
              </option>
            ) : null}
          </Select>
        </Field>
        {source ? (
          <Field label="has the answer">
            <Select
              value={answer ? answer.uid : ""}
              onChange={(event) => {
                const picked = answers.find((option) => option.uid === event.target.value);
                if (picked) onChange({ visibleWhen: { field: source.key, value: picked.value }, link: { question: source.uid, option: picked.uid } });
              }}
            >
              {answer ? null : (
                <option value="" disabled>
                  Choose an answer
                </option>
              )}
              {answers.map((option) => (
                <option key={option.uid} value={option.uid}>
                  {option.label.en.trim() || option.value}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
      </div>
      {problem ? <Hint tone="error">{problem}</Hint> : null}
    </div>
  );
}
