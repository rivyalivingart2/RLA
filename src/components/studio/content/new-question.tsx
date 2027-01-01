"use client";

import { useEffect, useRef, useState } from "react";
import { ActionForm } from "@/components/studio/action-form";
import { LeaveGuard } from "@/components/studio/leave-guard";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { contentLimits } from "@/features/content/docs";
import { createFaqAction } from "@/features/content/studio-actions";
import { newFaqFieldOf, type NewFaqField } from "./content-doc";
import { SourceField, type PolicyChoice, type Source } from "./source-field";
import { TopicField } from "./topic-fields";

type Typed = Source & { question: string; answer: string; topic: string };
const nothing: Typed = { question: "", answer: "", topic: "", source: "", policySlug: null };

/** The form that starts a question. Once it is saved the server opens its editor. */
export function NewQuestion({ topics, policies }: { topics: string[]; policies: PolicyChoice[] }) {
  const [typed, setTyped] = useState(nothing);
  /** Counts the questions started here. Next keeps this page after it is left, so the next one begins with an empty form. */
  const [started, setStarted] = useState(0);
  /** What the server would not take, and the field it is about. Pointed out there until that field is changed. */
  const [wrong, setWrong] = useState<{ field: NewFaqField; text: string } | null>(null);
  const pointedOut = useRef(wrong);
  const own = useRef<HTMLDivElement>(null);
  const set = (part: Partial<Typed>) => {
    setTyped((before) => ({ ...before, ...part }));
    setWrong((before) => (before && (before.field in part || (before.field === "source" && "policySlug" in part)) ? null : before));
  };
  const errorAt = (field: NewFaqField) => (wrong?.field === field ? wrong.text : undefined);

  // The form is longer than a phone's screen, so the person is brought to the field. Once for each refusal.
  useEffect(() => {
    if (pointedOut.current === wrong) return;
    pointedOut.current = wrong;
    if (wrong) own.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [wrong]);

  const start = async (form: FormData) => {
    try {
      const answer = await createFaqAction(form);
      const field = answer.error ? newFaqFieldOf(answer.error) : undefined;
      if (!answer.error || !field) return answer;
      setWrong({ field, text: answer.error });
      return {};
    } catch (opened) {
      if (sentElsewhere(opened)) {
        setTyped(nothing);
        setWrong(null);
        setStarted((before) => before + 1);
      }
      throw opened;
    }
  };

  return (
    <div ref={own}>
      <ActionForm key={started} action={start} submit="Save as a draft" opensPage className="flex max-w-(--container-form) flex-col gap-6">
        <Field label="Question" hint="In English, as a visitor would ask it." error={errorAt("question")} required>
          <Input name="question" value={typed.question} onChange={(event) => set({ question: event.target.value })} maxLength={contentLimits.question} autoComplete="off" />
        </Field>
        <Field label="Answer" hint="In plain words. Leave an empty line between paragraphs." error={errorAt("answer")} optionalText="may follow later">
          <Textarea name="answer" value={typed.answer} onChange={(event) => set({ answer: event.target.value })} maxLength={contentLimits.answer} rows={7} />
        </Field>
        <TopicField value={typed.topic} onChange={(topic) => set({ topic })} inUse={topics} error={errorAt("topic")} />
        <SourceField value={typed} onChange={set} policies={policies} error={errorAt("source")} />
        <input type="hidden" name="topic" value={typed.topic} />
        <input type="hidden" name="source" value={typed.source} />
        <input type="hidden" name="policySlug" value={typed.policySlug ?? ""} />
      </ActionForm>
      <LeaveGuard
        active={Object.values(typed).some(Boolean)}
        own={own}
        text="The new question is not saved yet. Save it as a draft first if you want to keep it."
      />
    </div>
  );
}
