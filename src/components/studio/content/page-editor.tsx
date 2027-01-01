"use client";

import { Section } from "@/components/studio/editor/editor-parts";
import { checkWith, type EditorRevision, type EditorServer } from "@/components/studio/editor/draft-doc";
import { EditorFrame } from "@/components/studio/editor/editor-frame";
import { TextField, Translations } from "@/components/studio/editor/localized-field";
import { useDraftEditor } from "@/components/studio/editor/use-draft-editor";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { contentLimits, pageDocSchema, pageProblems, websitePath, type PageDoc } from "@/features/content/docs";
import { infoPages, type InfoSlug } from "@/features/content/info-pages";
import type { DocPictures } from "@/features/content/types";
import { editorHref, hideText, pagePartOf, pageParts, policyParts, type PagePart } from "./content-doc";
import { recordActions } from "./record-actions";
import { TextSection } from "./text-section";

/** What every editor of the Content area is given besides its record. */
export type ContentEditorProps = {
  revisions: EditorRevision[];
  revisionLimit: number;
  /** After how many minutes without a request Studio logs a person out. */
  idleMinutes: number;
  /** Only the owner publishes, hides and deletes. */
  owner: boolean;
};

/** What a record with pictures needs besides. */
export type WithPictures = {
  /** The library pictures it uses, by their id. */
  pictures: DocPictures;
  /** The person who is logged in, whose unfinished uploads the library shows. */
  staffId: string;
};

type PageEditorProps = ContentEditorProps &
  WithPictures & {
    /** `menuName` is what the website's menu calls it, when it is in the menu. */
    page: EditorServer<PageDoc> & { id: string; slug: string; pageKind: "info" | "policy"; menuName?: string };
  };

/** An information page shows pictures that are part of its layout and are no library pictures of its text. Nothing in the editor shows them, so it is said. */
function ownPictures(slug: string): string | undefined {
  const count = slug in infoPages ? infoPages[slug as InfoSlug].images.length : 0;
  if (count === 0) return undefined;
  const fixed = count === 1 ? "The picture that came with this page belongs to its design and is not changed here." : `The ${count} pictures that came with this page belong to its design and are not changed here.`;
  return `${fixed} Pictures you add to the text are shown as well.`;
}

const checkPage = (work: PageDoc) => checkWith<PageDoc>(pageDocSchema, work);

/** The editor of an information page or a policy. Its address and its kind are fixed. */
export function PageEditor({ page, pictures, revisions, revisionLimit, idleMinutes, staffId, owner }: PageEditorProps) {
  const { slug, pageKind, published } = page;
  const policy = pageKind === "policy";
  const editor = useDraftEditor<PageDoc, PageDoc, PagePart>({
    what: "page",
    server: page,
    owner,
    idleMinutes,
    parts: policy ? policyParts : pageParts,
    partOf: pagePartOf,
    open: (doc) => doc,
    check: checkPage,
    problems: pageProblems,
    actions: recordActions("page", page),
  });
  const { work, set, shown, ids } = editor;

  return (
    <EditorFrame
      editor={editor}
      trail={[{ label: "Pages", href: "/studio/pages" }]}
      title={work.title.en.trim() || "Page without a title"}
      name={published.title.en.trim()}
      facts={<span>{policy ? "Policy" : page.menuName ? `Information page, ${page.menuName} in the menu` : "Information page"}</span>}
      href={editorHref("page", page)}
      websiteHref={`/en${websitePath("page", slug, pageKind)}`}
      hideText={hideText("page", slug, pageKind)}
      revisions={revisions}
      revisionLimit={revisionLimit}
    >
      <Section id={ids.title} title="Title">
        <TextField
          label="Title"
          hint="The heading at the top of the page."
          value={work.title.en}
          error={shown.find((problem) => /title/i.test(problem))}
          onChange={(en) => set({ title: { ...work.title, en } })}
          max={contentLimits.title}
          required
        />
        <Translations items={[{ label: "Title", text: work.title, onChange: (title) => set({ title }), max: contentLimits.title }]} />
      </Section>

      <TextSection id={ids.text} what="page" note={policy ? undefined : ownPictures(slug)} body={work.body} set={set} shown={shown} pictures={pictures} staffId={staffId} />

      {policy ? (
        <Section id={ids.date} title="Date it applies from">
          <Field
            label="Date"
            hint="Shown under the title. Left empty, the day the policy is published is used. When you change what the policy says, choose the day from which the new text applies."
            error={shown.find((problem) => /\bdate\b/.test(problem))}
          >
            <Input type="date" className="sm:max-w-64" value={work.effectiveOn ?? ""} onChange={(event) => set({ effectiveOn: event.target.value || null })} />
          </Field>
        </Section>
      ) : null}
    </EditorFrame>
  );
}
