"use client";

import { useRef, useState } from "react";
import { ActionForm } from "@/components/studio/action-form";
import { LeaveGuard } from "@/components/studio/leave-guard";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { contentLimits } from "@/features/content/docs";
import { createFaqAction } from "@/features/content/studio-actions";
import { SourceField, type PolicyChoice, type Source } from "./source-field";
import { TopicField } from "./topic-fields";

type Typed = Source & { question: string; answer: string; topic: string };
const nothing: Typed = { question: "", answer: "", topic: "", source: "", policySlug: null };

/** The form that starts a question. Once it is saved the server opens its editor. */
export function NewQuestion({ topics, policies }: { topics: string[]; policies: PolicyChoice[] }) {
  const [typed, setTyped] = useState(nothing);
  /** Counts the questions started here. Next keeps this page after it is left, so the next one begins with an empty form. */
  const [started, setStarted] = useState(0);
  const own = useRef<HTMLDivElement>(null);
  const set = (part: Partial<Typed>) => setTyped((before) => ({ ...before, ...part }));

  const start = async (form: FormData) => {
    try {
      return await createFaqAction(form);
    } catch (opened) {
      if (sentElsewhere(opened)) {
        setTyped(nothing);
        setStarted((before) => before + 1);
      }
      throw opened;
    }
  };

  return (
    <div ref={own}>
      <ActionForm key={started} action={start} submit="Save as a draft" opensPage className="flex max-w-(--container-form) flex-col gap-6">
        <Field label="Question" hint="In English, as a visitor would ask it." required>
          <Input name="question" value={typed.question} onChange={(event) => set({ question: event.target.value })} maxLength={contentLimits.question} autoComplete="off" />
        </Field>
        <Field label="Answer" hint="In plain words. Leave an empty line between paragraphs." optionalText="may follow later">
          <Textarea name="answer" value={typed.answer} onChange={(event) => set({ answer: event.target.value })} maxLength={contentLimits.answer} rows={7} />
        </Field>
        <TopicField value={typed.topic} onChange={(topic) => set({ topic })} inUse={topics} />
        <SourceField value={typed} onChange={set} policies={policies} />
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
