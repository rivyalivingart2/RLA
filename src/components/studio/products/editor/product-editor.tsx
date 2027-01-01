"use client";

import { useCallback } from "react";
import type { EditorRevision } from "@/components/studio/editor/draft-doc";
import { EditorFrame } from "@/components/studio/editor/editor-frame";
import { useDraftEditor } from "@/components/studio/editor/use-draft-editor";
import { publishProblems, type ProductDoc } from "@/features/products/doc";
import { discardProductDraftAction, publishProductAction, restoreRevisionAction, saveProductDraftAction, setProductStatusAction } from "@/features/products/studio-actions";
import { CategorySection, DetailsSection, PriceSection } from "./details-sections";
import { checkDoc, hiddenBecause, keepRows, onlyMissing, openDoc, partOf, parts, type EditorCollection, type EditorDoc, type EditorProduct, type EditorStaff, type FieldRow, type PartKey, type PictureRow, type VariantRow } from "./editor-doc";
import { PicturesEditor } from "./pictures-editor";
import { QuestionsEditor } from "./questions-editor";
import { VariantsEditor } from "./variants-editor";

type ProductEditorProps = {
  product: EditorProduct;
  /** The latest published versions, newest first. */
  revisions: EditorRevision[];
  /** How many versions the page is given at most. */
  revisionLimit: number;
  /** After how many minutes without a request Studio logs a person out. */
  idleMinutes: number;
  /** The collections and their categories, for the category list. */
  collections: EditorCollection[];
  staff: EditorStaff;
};

/** The product editor: the parts of the page, on the machinery every Studio editor shares. */
export function ProductEditor({ product, revisions, revisionLimit, idleMinutes, collections, staff }: ProductEditorProps) {
  const { id, published } = product;
  const editor = useDraftEditor<ProductDoc, EditorDoc, PartKey>({
    what: "product",
    server: product,
    owner: staff.role === "owner",
    idleMinutes,
    parts,
    partOf,
    open: openDoc,
    check: checkDoc,
    problems: publishProblems,
    waits: onlyMissing,
    // Publishing gives new variants their lasting ids.
    keep: keepRows,
    offWebsite: (doc) => hiddenBecause(doc.categoryId, collections),
    actions: {
      save: (input) => saveProductDraftAction({ id, ...input }),
      publish: (input) => publishProductAction({ id, ...input }),
      discard: (input) => discardProductDraftAction({ id, ...input }),
      restore: (input) => restoreRevisionAction({ id, ...input }),
      setStatus: (status) => {
        const form = new FormData();
        form.set("status", status);
        form.append("ids", id);
        return setProductStatusAction(form);
      },
    },
  });
  const { work, set, shown, ids } = editor;

  // These stay the same functions for as long as the editor is open, so a part is drawn again only for a change of its own.
  const setVariants = useCallback((variants: VariantRow[]) => set({ variants }), [set]);
  const setImages = useCallback((images: PictureRow[]) => set({ images }), [set]);
  const setFields = useCallback((fields: FieldRow[]) => set({ fields }), [set]);

  return (
    <EditorFrame
      editor={editor}
      trail={[{ label: "Products", href: "/studio/products" }]}
      title={work.name.en.trim() || "Product without a name"}
      name={published.name.en.trim()}
      facts={<span>Reference {id}</span>}
      href={`/studio/products/${encodeURIComponent(id)}`}
      websiteHref={`/en/shop/${published.slug}`}
      hideText="Visitors will no longer find it in the shop, and its page will not open. Nothing is deleted: you can show it again at any time."
      revisions={revisions}
      revisionLimit={revisionLimit}
    >
      <DetailsSection id={ids.details} doc={work} set={set} shown={shown} />
      <CategorySection id={ids.category} doc={work} set={set} shown={shown} collections={collections} publicSlug={product.everPublished ? published.slug : undefined} />
      <PriceSection id={ids.price} doc={work} set={set} shown={shown} />
      <VariantsEditor id={ids.variants} variants={work.variants} onChange={setVariants} shown={shown} />
      <PicturesEditor id={ids.pictures} images={work.images} onChange={setImages} shown={shown} pictures={product.pictures} staffId={staff.id} />
      <QuestionsEditor id={ids.questions} fields={work.fields} onChange={setFields} shown={shown} missing={editor.missing} asked={editor.asked} />
    </EditorFrame>
  );
}
