"use client";

import { useCallback, useMemo, useState } from "react";
import { hideText } from "@/components/studio/content/content-doc";
import type { ContentEditorProps } from "@/components/studio/content/page-editor";
import type { LeftPicture } from "@/components/studio/deleted-note";
import { AddressField } from "@/components/studio/editor/address-field";
import { checkWith, type EditorServer } from "@/components/studio/editor/draft-doc";
import { EditorFrame } from "@/components/studio/editor/editor-frame";
import { Section } from "@/components/studio/editor/editor-parts";
import { TextField, Translations } from "@/components/studio/editor/localized-field";
import { useDraftEditor } from "@/components/studio/editor/use-draft-editor";
import { Checkbox } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { creationDocSchema, creationLimits, type CreationDoc } from "@/features/creations/doc";
import type { Design } from "@/features/creations/studio";
import type { CreationPicture, CreationPictures } from "@/features/creations/types";
import { consentActions } from "./consent-actions";
import { consentFrame } from "./consent-doc";
import { creationPartOf, creationParts, problemsOnPage, type CreationPart } from "./creation-doc";
import { DesignField } from "./design-field";
import { PermissionPart } from "./permission-part";
import { PicturesPart } from "./pictures-part";

type CreationEditorProps = ContentEditorProps & {
  /** `slug` is the address the creation has on the website now. */
  creation: EditorServer<CreationDoc> & { id: string; slug: string };
  /** What the library says of the pictures that the published version and the draft use. */
  pictures: CreationPictures;
  /** Every product, to link one. */
  designs: Design[];
  /** The pictures that are used nowhere once this is deleted. */
  left: LeftPicture[];
  /** Today's date in India (YYYY-MM-DD). */
  today: string;
  staffId: string;
};

const checkCreation = (work: CreationDoc) => checkWith<CreationDoc>(creationDocSchema, work);

/** The editor of a creation: a finished piece with its story, real photographs and the customer's permission. */
export function CreationEditor({ creation, pictures, designs, left, today, revisions, revisionLimit, idleMinutes, staffId, owner }: CreationEditorProps) {
  const { slug, published } = creation;
  /** Pictures chosen or taken out since the page was loaded. What the server says of one is newer. */
  const [known, setKnown] = useState<CreationPictures>({});
  const library = useMemo(() => ({ ...known, ...pictures }), [known, pictures]);
  const remember = useCallback((items: CreationPicture[]) => setKnown((before) => ({ ...before, ...Object.fromEntries(items.map((item) => [item.id, item])) })), []);
  const problems = useCallback((doc: CreationDoc) => problemsOnPage(doc, library, today), [library, today]);

  const editor = useDraftEditor<CreationDoc, CreationDoc, CreationPart>({
    what: "creation",
    server: creation,
    owner,
    idleMinutes,
    parts: creationParts,
    partOf: creationPartOf,
    open: (doc) => doc,
    check: checkCreation,
    problems,
    actions: consentActions("creation", creation, left),
  });
  const { work, set, shown, ids } = editor;
  const error = (part: CreationPart, about?: RegExp) => shown.find((problem) => creationPartOf(problem) === part && (!about || about.test(problem)));
  const setPictures = useCallback((next: string[]) => set({ pictures: next }), [set]);

  return (
    <EditorFrame
      editor={editor}
      {...consentFrame("creation", creation)}
      title={work.title.en.trim() || "Creation without a title"}
      name={published.title.en.trim()}
      websiteHref={`/en/creations/${slug}`}
      hideText={hideText("creation", slug)}
      revisions={revisions}
      revisionLimit={revisionLimit}
    >
      <Section id={ids.title} title="Title and story">
        <TextField
          label="Title"
          hint="What the piece is, as a visitor would say it."
          value={work.title.en}
          error={error("title", /\btitle\b/i)}
          onChange={(en) => set({ title: { ...work.title, en } })}
          max={creationLimits.title}
          required
        />
        <TextField
          label="Story"
          hint="How it came about, in plain words. Leave an empty line between paragraphs. Name or describe a customer only as they agreed."
          value={work.story.en}
          error={error("title", /\bstory\b/)}
          onChange={(en) => set({ story: { ...work.story, en } })}
          max={creationLimits.story}
          rows={7}
          optional
        />
        <Translations
          items={[
            { label: "Title", text: work.title, onChange: (title) => set({ title }), max: creationLimits.title },
            { label: "Story", text: work.story, onChange: (story) => set({ story }), max: creationLimits.story, rows: 7 },
          ]}
        />
      </Section>

      <PicturesPart id={ids.pictures} value={work.pictures} onChange={setPictures} library={library} onKnown={remember} shown={shown} staffId={staffId} />

      <Section id={ids.details} title="Details">
        <DesignField value={work.productId} onChange={(productId) => set({ productId })} designs={designs} error={error("details", /\bdesign\b/)} />
        <Field label="Finished on" optionalText="optional" hint="Visitors see the month and the year. Until you change the order yourself, the gallery shows the latest first by this day. After that a new creation starts at the top." error={error("details", /\bfinish date\b/)}>
          <Input type="date" className="sm:max-w-64" max={today} value={work.completedOn ?? ""} onChange={(event) => set({ completedOn: event.target.value || null })} />
        </Field>
        <Checkbox checked={work.featured} onChange={(event) => set({ featured: event.target.checked })}>
          Featured
          <span className="type-caption block">It comes before the others in the section of the home page.</span>
        </Checkbox>
      </Section>

      <PermissionPart id={ids.permission} what="creation" value={work} onChange={set} shown={shown} today={today} />

      <Section id={ids.address} title="Address">
        <AddressField
          what="creation"
          base="/creations/"
          example="name-of-the-piece"
          value={work.slug}
          onChange={(next) => set({ slug: next })}
          max={creationLimits.slug}
          error={error("address")}
          publicSlug={creation.everPublished ? slug : undefined}
        />
      </Section>
    </EditorFrame>
  );
}
