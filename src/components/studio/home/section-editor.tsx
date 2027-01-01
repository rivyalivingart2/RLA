"use client";

import { RotateCcw } from "lucide-react";
import { checkWith, type Checked, type EditorRevision, type EditorServer } from "@/components/studio/editor/draft-doc";
import { EditorFrame } from "@/components/studio/editor/editor-frame";
import { Hint, Section, smallButton } from "@/components/studio/editor/editor-parts";
import { TextField, Translations } from "@/components/studio/editor/localized-field";
import { PictureField } from "@/components/studio/editor/picture-field";
import type { EditorPicture } from "@/components/studio/editor/thumb";
import { useDraftEditor } from "@/components/studio/editor/use-draft-editor";
import type { LocalizedText } from "@/db/schema";
import { discardRecordDraftAction, publishRecordAction, restoreRecordAction, saveRecordDraftAction } from "@/features/content/studio-actions";
import { homeSectionDefs, homeSectionKeys, homeSectionSchema, ownText, sectionProblems, type HomeSectionDoc, type HomeSectionKey, type HomeTextField } from "@/features/home/sections";
import { showHomeSectionAction } from "@/features/home/studio-actions";

type SectionEditorProps = {
  section: EditorServer<HomeSectionDoc> & {
    key: HomeSectionKey;
    /** The library pictures the published version and the draft use, by their id. */
    pictures: Record<string, EditorPicture>;
    /** Why visitors do not see it although it is shown, as part of a sentence. */
    waitsFor?: string;
  };
  /** The latest published versions, newest first, and how many the page is given at most. */
  revisions: EditorRevision[];
  revisionLimit: number;
  /** After how many minutes without a request Studio logs a person out. */
  idleMinutes: number;
  staff: { id: string; owner: boolean };
};

type Part = "words" | "pictures";
const wordsPart = { key: "words", title: "Words" } as const;
const picturesPart = { key: "pictures", title: "Pictures" } as const;

/** What the editor needs to know of each section. Made once, because the checks run at every letter typed. */
const rules = Object.fromEntries(
  homeSectionKeys.map((key) => {
    const schema = homeSectionSchema(key);
    const pictures = homeSectionDefs[key].pictures;
    return [
      key,
      {
        parts: pictures.length > 0 ? [wordsPart, picturesPart] : [wordsPart],
        partOf: (problem: string): Part => (/^(The picture|A picture) /.test(problem) ? "pictures" : "words"),
        check: (work: HomeSectionDoc): Checked<HomeSectionDoc> => checkWith(schema, work),
        problems: (doc: HomeSectionDoc) => sectionProblems(key, doc),
      },
    ];
  }),
) as Record<HomeSectionKey, { parts: { key: Part; title: string }[]; partOf: (problem: string) => Part; check: (work: HomeSectionDoc) => Checked<HomeSectionDoc>; problems: (doc: HomeSectionDoc) => string[] }>;

/** The problem that is about one text or picture: every sentence names it, in quotes or at its start. */
const problemOf = (shown: string[], label: string) => shown.find((problem) => problem.includes(`"${label}"`) || problem.startsWith(`${label} may be`));
const noText: LocalizedText = { en: "" };

/** The editor of one section of the home page: its words in three languages and its pictures, on the machinery every Studio editor shares. */
export function SectionEditor({ section, revisions, revisionLimit, idleMinutes, staff }: SectionEditorProps) {
  const { key: id } = section;
  const { name, about, texts, pictures, canHide } = homeSectionDefs[id];
  const { parts, partOf, check, problems } = rules[id];
  const record = { kind: "home", id } as const;
  const editor = useDraftEditor<HomeSectionDoc, HomeSectionDoc, Part>({
    what: "section",
    server: section,
    owner: staff.owner,
    idleMinutes,
    parts,
    partOf,
    open: (doc) => doc,
    check,
    problems,
    offWebsite: () => section.waitsFor,
    actions: {
      save: (input) => saveRecordDraftAction({ ...record, ...input }),
      publish: (input) => publishRecordAction({ ...record, ...input }),
      discard: (input) => discardRecordDraftAction({ ...record, ...input }),
      restore: (input) => restoreRecordAction({ ...record, ...input }),
      ...(canHide ? { setStatus: (status: "published" | "hidden") => showHomeSectionAction({ key: id, visible: status === "published" }) } : {}),
    },
  });
  const { work, set, shown, ids } = editor;
  const setText = (key: string, text: LocalizedText) => set((now) => ({ texts: { ...now.texts, [key]: text } }));
  const setPicture = (key: string, mediaId: string | null) => set((now) => ({ pictures: { ...now.pictures, [key]: mediaId } }));

  return (
    <EditorFrame
      editor={editor}
      trail={[
        { label: "Content", href: "/studio/pages" },
        { label: "Home page", href: "/studio/pages/home" },
      ]}
      title={name}
      facts={<span>{about}</span>}
      href={`/studio/pages/home/${id}`}
      previewHref={`/studio/pages/home/preview#section-${id}`}
      websiteHref="/en"
      hideText="Visitors no longer see this section. Its words and pictures are kept, and you can show it again at any time."
      revisions={revisions}
      revisionLimit={revisionLimit}
    >
      <Section id={ids.words} title="Words" note="What visitors read in this section. The fields hold the words as they are now.">
        {texts.map((field) => (
          <WordsField key={field.key} field={field} text={work.texts[field.key] ?? noText} onChange={(text) => setText(field.key, text)} error={problemOf(shown, field.label)} />
        ))}
        <Translations items={texts.map((field) => ({ label: field.label, text: work.texts[field.key] ?? noText, onChange: (text) => setText(field.key, text), max: field.max, rows: field.long ? 3 : undefined }))} />
        <Hint>A translation may stay empty. Visitors then read the website&apos;s own translation for as long as the English is the website&apos;s own, and your English once you have changed it.</Hint>
      </Section>

      {pictures.length > 0 ? (
        <Section id={ids.pictures} title="Pictures" note="Pictures of the library. A design visualization is marked as one on the page.">
          {pictures.map((field) => (
            <PictureField
              key={field.key}
              label={field.label}
              hint={field.hint}
              error={problemOf(shown, field.label)}
              value={work.pictures[field.key] ?? null}
              onChange={(mediaId) => setPicture(field.key, mediaId)}
              empty="None is chosen, so the site takes one itself."
              pictures={section.pictures}
              what="section"
              staffId={staff.id}
            />
          ))}
        </Section>
      ) : null}
    </EditorFrame>
  );
}

type WordsFieldProps = { field: HomeTextField; text: LocalizedText; onChange: (text: LocalizedText) => void; error?: string };

/** One English text. Where it differs from the website's own words, a quiet button brings those back, with their own translations. */
function WordsField({ field, text, onChange, error }: WordsFieldProps) {
  const own = ownText(field).en;
  return (
    <div className="flex flex-col items-start gap-1">
      <TextField
        label={field.label}
        hint={field.hint}
        error={error}
        value={text.en}
        onChange={(en) => onChange({ ...text, en })}
        max={field.max}
        rows={field.long ? 3 : undefined}
        required={field.required}
        optional={!field.required}
        className="w-full"
      />
      {text.en.trim() === own ? null : (
        <button type="button" onClick={() => onChange({ en: own })} className={`${smallButton("ghost")} -ml-4`}>
          <RotateCcw aria-hidden="true" />
          Put the website&apos;s own words back
          <span className="sr-only">: {field.label}</span>
        </button>
      )}
    </div>
  );
}
