"use client";

import { useCallback } from "react";
import { rememberDeleted } from "@/components/studio/deleted-note";
import { AddressField } from "@/components/studio/editor/address-field";
import { checkWith, type EditorServer } from "@/components/studio/editor/draft-doc";
import { EditorFrame } from "@/components/studio/editor/editor-frame";
import { Hint, NumberField, Section } from "@/components/studio/editor/editor-parts";
import { TextField, Translations } from "@/components/studio/editor/localized-field";
import { useDraftEditor } from "@/components/studio/editor/use-draft-editor";
import { contentLimits, faqDocSchema, faqProblems, type FaqDoc } from "@/features/content/docs";
import { deleteFaqAction } from "@/features/content/studio-actions";
import { editorHref, faqPartOf, faqParts, hideText, type FaqPart } from "./content-doc";
import type { ContentEditorProps } from "./page-editor";
import { recordActions } from "./record-actions";
import { SourceField, type PolicyChoice } from "./source-field";
import { TopicField } from "./topic-fields";

type QuestionEditorProps = ContentEditorProps & {
  /** `slug` is the address the question has on the website now. */
  question: EditorServer<FaqDoc> & { id: string; slug: string };
  /** The topics in use among the questions. */
  topics: string[];
  policies: PolicyChoice[];
};

const checkQuestion = (work: FaqDoc) => checkWith<FaqDoc>(faqDocSchema, work);

/** The editor of a question with its answer. The owner can also delete the question here. */
export function QuestionEditor({ question, topics, policies, revisions, revisionLimit, idleMinutes, owner }: QuestionEditorProps) {
  const { id, slug, published, everPublished } = question;
  const problems = useCallback((doc: FaqDoc) => faqProblems(doc, { published, everPublished }), [published, everPublished]);
  const title = (doc: FaqDoc) => doc.question.en.trim();
  const editor = useDraftEditor<FaqDoc, FaqDoc, FaqPart>({
    what: "question",
    server: question,
    owner,
    idleMinutes,
    parts: faqParts,
    partOf: faqPartOf,
    open: (doc) => doc,
    check: checkQuestion,
    problems,
    actions: {
      ...recordActions("faq", question),
      remove: async () => {
        try {
          return await deleteFaqAction({ id });
        } catch (opened) {
          // Once it is deleted the server opens the list, which says so.
          rememberDeleted(opened, "/studio/pages/questions", title(everPublished ? published : (question.draft?.doc ?? published)) || "a question without words");
          throw opened;
        }
      },
    },
  });
  const { work, set, shown, ids } = editor;
  const error = (part: FaqPart, about: RegExp) => shown.find((problem) => faqPartOf(problem) === part && about.test(problem));

  return (
    <EditorFrame
      editor={editor}
      trail={[{ label: "Questions", href: "/studio/pages/questions" }]}
      title={title(work) || "Question without words"}
      name={title(published)}
      href={editorHref("faq", question)}
      websiteHref={`/en/faq/${slug}`}
      hideText={hideText("faq", slug)}
      deleteText="Its page then says that it was not found, and the question leaves every list. This cannot be undone. Its last text is kept under the list of questions, so it can be written again by hand."
      revisions={revisions}
      revisionLimit={revisionLimit}
    >
      <Section id={ids.question} title="Question and answer">
        <TextField
          label="Question"
          hint="As a visitor would ask it."
          value={work.question.en}
          error={error("question", /\bquestion\b/)}
          onChange={(en) => set({ question: { ...work.question, en } })}
          max={contentLimits.question}
          required
        />
        <TextField
          label="Answer"
          hint="Plain words. Leave an empty line between paragraphs."
          value={work.answer.en}
          error={error("question", /\banswer\b/)}
          onChange={(en) => set({ answer: { ...work.answer, en } })}
          max={contentLimits.answer}
          rows={9}
          required
        />
        <Translations
          items={[
            { label: "Question", text: work.question, onChange: (next) => set({ question: next }), max: contentLimits.question },
            { label: "Answer", text: work.answer, onChange: (answer) => set({ answer }), max: contentLimits.answer, rows: 9 },
          ]}
        />
      </Section>

      <Section id={ids.source} title="Topic and source">
        <TopicField value={work.topic} onChange={(topic) => set({ topic })} inUse={topics} error={error("source", /\btopic\b/)} />
        <SourceField value={work} onChange={({ source, policySlug }) => set({ source, policySlug })} policies={policies} error={error("source", /\bsource\b|\bpolicy\b/)} />
      </Section>

      <Section id={ids.address} title="Address and order">
        {everPublished ? (
          <div className="flex flex-col gap-1">
            <p className="text-(length:--text-small) wrap-anywhere">
              <span className="text-muted">The page address is </span>/faq/{slug}
            </p>
            <Hint>It cannot change any more, because visitors may know it.</Hint>
          </div>
        ) : (
          <AddressField
            what="question"
            base="/faq/"
            example="how-long-does-delivery-take"
            value={work.slug}
            onChange={(next) => set({ slug: next })}
            max={contentLimits.slug}
            error={error("address", /\baddress\b/)}
          />
        )}
        <NumberField
          label="Order in the list"
          hint="A question with a smaller number comes first."
          error={error("address", /^The order/)}
          value={work.sortOrder}
          onChange={(sortOrder) => set({ sortOrder: sortOrder ?? 0 })}
          max={contentLimits.sortOrder}
        />
      </Section>
    </EditorFrame>
  );
}
