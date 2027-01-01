"use client";

import { Check, Plus } from "lucide-react";
import { useId, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import { focusIsLost } from "@/components/studio/confirm-dialog";
import { Hint } from "@/components/studio/editor/editor-parts";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { contentLimits } from "@/features/content/docs";
import { cn } from "@/lib/utils";
import { asTopic, toggledTopics } from "./content-doc";

/* A topic is English text. Visitors filter the journal and the questions by it, so a new one is written only when none fits. */

type AddTopicProps = {
  /** The topics that are in use. One that is typed again in other capitals is taken as it is spelled there. */
  inUse: readonly string[];
  onAdd: (topic: string) => void;
  /** True when no more topics may be added. */
  full?: boolean;
};

/** The button that opens a field for a topic that is not in the list, and the field. */
function AddTopic({ inUse, onAdd, full = false }: AddTopicProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  // It closes with the last tick that fits, and does not open again by itself when a tick is taken away.
  if (open && full) setOpen(false);
  const close = (topic: string) => {
    if (topic) onAdd(topic);
    setOpen(false);
    // The field is gone. If that left the keyboard nowhere, it carries on from the button that stands in its place.
    requestAnimationFrame(() => {
      if (focusIsLost()) button.current?.focus();
    });
  };
  if (open) return <NewTopic inUse={inUse} onClose={close} />;
  return (
    <Button ref={button} variant="ghost" size="sm" className="-ml-2 min-h-11 self-start" aria-disabled={full || undefined} onClick={full ? undefined : () => setOpen(true)}>
      <Plus aria-hidden="true" />
      Add a new topic
    </Button>
  );
}

/**
 * The field itself. `onClose` gets the topic, or "" when none was written.
 * Going on to another part of the page adds what was typed as well: whoever
 * presses "Save draft" straight after typing meant it.
 */
function NewTopic({ inUse, onClose }: { inUse: readonly string[]; onClose: (topic: string) => void }) {
  const [typed, setTyped] = useState("");
  /** Taking the field away may count as leaving it, which would close it twice. */
  const closed = useRef(false);
  const close = (topic: string) => {
    if (closed.current) return;
    closed.current = true;
    onClose(topic);
  };
  const add = () => close(asTopic(typed, inUse));
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") close("");
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    // It would send the form around it.
    event.preventDefault();
    add();
  };
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    // Going to another window and back is no leaving: the field still has the cursor then.
    if (event.currentTarget.contains(event.relatedTarget) || document.activeElement === event.target) return;
    if (typed.trim()) add();
  };
  return (
    <div onBlur={onBlur} className="flex flex-wrap items-end gap-2">
      <Field label="New topic, in English" hint="One to three words, such as Care or Wedding flowers." className="min-w-0 flex-1 basis-56 sm:max-w-80">
        <Input autoFocus autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value)} onKeyDown={onKeyDown} maxLength={contentLimits.topic} />
      </Field>
      {/* A press keeps the cursor in the field until the button has done its work. */}
      <Button variant="outline" aria-disabled={!typed.trim() || undefined} onMouseDown={(event) => event.preventDefault()} onClick={typed.trim() ? add : undefined}>
        Add
        <span className="sr-only"> the topic</span>
      </Button>
      <Button variant="ghost" onMouseDown={(event) => event.preventDefault()} onClick={() => close("")}>
        Cancel
        <span className="sr-only"> the new topic</span>
      </Button>
    </div>
  );
}

type TopicsFieldProps = {
  value: string[];
  onChange: (topics: string[]) => void;
  inUse: readonly string[];
  error?: string;
};

/** The topics of an article: the ones in use to tick, a field for a new one, and which of the ticked ones is shown with the article. */
export function TopicsField({ value, onChange, inUse, error }: TopicsFieldProps) {
  const id = useId();
  // The ticked ones first, as the page opens. After that nothing changes place under the finger.
  const [offered, setOffered] = useState(() => [...value, ...inUse.filter((topic) => !value.includes(topic))]);
  const most = contentLimits.topics;
  const full = value.length >= most;
  // A topic that came back with the document after publishing is offered as well.
  const all = [...offered, ...value.filter((topic) => !offered.includes(topic))];

  const add = (topic: string) => {
    setOffered((before) => (before.includes(topic) ? before : [...before, topic]));
    if (!value.includes(topic)) onChange(toggledTopics(value, topic, most));
  };

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-labelledby={id} aria-describedby={[`${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ")} className="flex flex-col gap-2">
        <p id={id} className="text-(length:--text-small) font-semibold">
          Topics
        </p>
        <p id={`${id}-hint`} className="type-caption -mt-1">
          1 to {most}. Visitors use them to find articles in the journal.
        </p>
        <ul role="list" className="flex flex-wrap gap-2">
          {all.map((topic) => {
            const ticked = value.includes(topic);
            return (
              <li key={topic}>
                <button
                  type="button"
                  aria-pressed={ticked}
                  aria-disabled={(full && !ticked) || undefined}
                  onClick={() => onChange(toggledTopics(value, topic, most))}
                  className={cn(
                    "inline-flex min-h-11 max-w-full items-center gap-2 rounded-(--radius-button) border border-line px-3 text-left text-(length:--text-small) wrap-anywhere transition-colors duration-(--duration-micro) hover:border-gold",
                    "aria-pressed:border-gold aria-pressed:text-accent-strong aria-disabled:cursor-not-allowed aria-disabled:border-line aria-disabled:text-muted",
                  )}
                >
                  {ticked ? <Check aria-hidden="true" strokeWidth={3} className="size-4 shrink-0" /> : null}
                  {topic}
                </button>
              </li>
            );
          })}
        </ul>
        {error ? (
          <p id={`${id}-error`} className="text-(length:--text-small) text-error">
            {error}
          </p>
        ) : null}
      </div>

      {full ? <Hint>An article may have up to {most} topics. Take a tick away to choose another.</Hint> : null}
      <AddTopic inUse={all} onAdd={add} full={full} />

      {value.length > 1 ? (
        <Field label="Main topic" hint="Shown with the article. Other articles with the same main topic are suggested under it." className="sm:max-w-80">
          <Select value={value[0]} onChange={(event) => onChange([event.target.value, ...value.filter((topic) => topic !== event.target.value)])}>
            {value.map((topic) => (
              <option key={topic} value={topic}>
                {topic}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
    </div>
  );
}

type TopicFieldProps = {
  value: string;
  onChange: (topic: string) => void;
  inUse: readonly string[];
  error?: string;
};

/** The one topic of a question: one of those in use, or a new one. */
export function TopicField({ value, onChange, inUse, error }: TopicFieldProps) {
  const all = value && !inUse.includes(value) ? [...inUse, value] : inUse;
  return (
    <div className="flex flex-col gap-3">
      <Field label="Topic" hint="Visitors use it to find answers in the list of questions." error={error} className="sm:max-w-80">
        <Select value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">Choose a topic</option>
          {all.map((topic) => (
            <option key={topic} value={topic}>
              {topic}
            </option>
          ))}
        </Select>
      </Field>
      <AddTopic inUse={all} onAdd={onChange} />
    </div>
  );
}
