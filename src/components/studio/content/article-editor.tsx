"use client";

import { AddressField } from "@/components/studio/editor/address-field";
import { checkWith, type EditorServer } from "@/components/studio/editor/draft-doc";
import { EditorFrame } from "@/components/studio/editor/editor-frame";
import { Section } from "@/components/studio/editor/editor-parts";
import { TextField, Translations } from "@/components/studio/editor/localized-field";
import { PictureField } from "@/components/studio/editor/picture-field";
import { useDraftEditor } from "@/components/studio/editor/use-draft-editor";
import { contentLimits, postDocSchema, postProblems, type PostDoc } from "@/features/content/docs";
import { editorHref, hideText, postPartOf, postParts, type PostPart } from "./content-doc";
import type { ContentEditorProps, WithPictures } from "./page-editor";
import { recordActions } from "./record-actions";
import { TextSection } from "./text-section";
import { TopicsField } from "./topic-fields";

type ArticleEditorProps = ContentEditorProps &
  WithPictures & {
    /** `slug` is the address the article has on the website now. */
    article: EditorServer<PostDoc> & { id: string; slug: string };
    /** The topics in use in the journal. */
    topics: string[];
  };

const checkArticle = (work: PostDoc) => checkWith<PostDoc>(postDocSchema, work);

/** The editor of a journal article. */
export function ArticleEditor({ article, pictures, topics, revisions, revisionLimit, idleMinutes, staffId, owner }: ArticleEditorProps) {
  const { slug, published } = article;
  const editor = useDraftEditor<PostDoc, PostDoc, PostPart>({
    what: "article",
    server: article,
    owner,
    idleMinutes,
    parts: postParts,
    partOf: postPartOf,
    open: (doc) => doc,
    check: checkArticle,
    problems: postProblems,
    actions: recordActions("post", article),
  });
  const { work, set, shown, ids } = editor;
  const error = (part: PostPart, about?: RegExp) => shown.find((problem) => postPartOf(problem) === part && (!about || about.test(problem)));

  return (
    <EditorFrame
      editor={editor}
      trail={[{ label: "Journal", href: "/studio/pages/journal" }]}
      title={work.title.en.trim() || "Article without a title"}
      name={published.title.en.trim()}
      href={editorHref("post", article)}
      websiteHref={`/en/journal/${slug}`}
      hideText={hideText("post", slug)}
      revisions={revisions}
      revisionLimit={revisionLimit}
    >
      <Section id={ids.title} title="Title and description">
        <TextField label="Title" value={work.title.en} error={error("title", /title/i)} onChange={(en) => set({ title: { ...work.title, en } })} max={contentLimits.title} required />
        <TextField
          label="Short description"
          hint="One or two sentences, shown in the journal, on the home page and in search results."
          value={work.excerpt.en}
          error={error("title", /short description/i)}
          onChange={(en) => set({ excerpt: { ...work.excerpt, en } })}
          max={contentLimits.excerpt}
          rows={3}
          required
        />
        <Translations
          items={[
            { label: "Title", text: work.title, onChange: (title) => set({ title }), max: contentLimits.title },
            { label: "Short description", text: work.excerpt, onChange: (excerpt) => set({ excerpt }), max: contentLimits.excerpt, rows: 3 },
          ]}
        />
      </Section>

      <TextSection id={ids.text} what="article" body={work.body} set={set} shown={shown} pictures={pictures} staffId={staffId} />

      <Section id={ids.topics} title="Topics and cover">
        <TopicsField value={work.topics} onChange={(next) => set({ topics: next })} inUse={topics} error={error("topics", /\btopics?\b/i)} />
        <PictureField
          label="Cover picture"
          hint="At the top of the article, and on the home page while it is the newest."
          error={error("topics", /cover picture/i)}
          value={work.coverId}
          onChange={(coverId) => set({ coverId })}
          empty="Without one, the text follows straight after the title and the short description."
          pictures={pictures}
          what="article"
          staffId={staffId}
        />
      </Section>

      <Section id={ids.address} title="Address">
        <AddressField
          what="article"
          base="/journal/"
          example="caring-for-resin"
          value={work.slug}
          onChange={(next) => set({ slug: next })}
          max={contentLimits.slug}
          error={error("address")}
          publicSlug={article.everPublished ? slug : undefined}
        />
      </Section>
    </EditorFrame>
  );
}
