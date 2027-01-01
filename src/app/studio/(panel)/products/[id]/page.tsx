import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { dateTime } from "@/components/studio/format";
import type { EditorPicture } from "@/components/studio/products/editor/editor-doc";
import { ProductEditor } from "@/components/studio/products/editor/product-editor";
import { Skeleton } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { getStudioProduct, listRevisions, revisionsShown } from "@/features/products/studio";
import { listTaxonomy } from "@/features/products/taxonomy";
import { sessionRules } from "@/features/staff/store";
import { requireStaff } from "@/lib/auth/session";

type Props = PageProps<"/studio/products/[id]">;

export const metadata: Metadata = { title: "Edit product" };

/**
 * The product editor: everything about one product, saved as a draft that
 * visitors do not see until the owner publishes it. Every signed-in staff
 * member may open it and save a draft.
 */
export default function ProductEditorPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Editor {...props} />
    </Suspense>
  );
}

/** Reads the product, its history and the categories, and hands them to the editor as plain data. Signed-in staff only. */
async function Editor({ params }: Props) {
  const staff = await requireStaff();
  const { id } = await params;
  // A reference is short. Whether a product has it is for the database to say.
  if (id.length > 40) notFound();

  const db = getDb();
  const [product, revisions, taxonomy] = await Promise.all([getStudioProduct(db, staff, id), listRevisions(db, staff, id), listTaxonomy(db, staff)]);
  if (!product) notFound();

  const pictures = Object.fromEntries(
    Object.entries(product.pictures).map(([mediaId, { src, srcSet, alt, focalX, focalY, visualization }]): [string, EditorPicture] => [mediaId, { src, srcSet, alt, focalX, focalY, visualization }]),
  );

  return (
    <ProductEditor
      // One editor for each person and product: what one person typed is never shown to another on the same computer.
      key={`${staff.id}:${product.id}`}
      product={{
        id: product.id,
        status: product.status,
        version: product.version,
        everPublished: product.publishedAt !== null,
        published: product.published,
        ...(product.draft ? { draft: { doc: product.draft.doc, savedBy: product.draft.savedBy.name, savedOn: dateTime(new Date(product.draft.savedAt)) } } : {}),
        pictures,
      }}
      revisions={revisions.map((revision) => ({ id: revision.id, when: dateTime(revision.createdAt), by: revision.staffName, changed: revision.changed }))}
      revisionLimit={revisionsShown}
      idleMinutes={sessionRules.idle / 60_000}
      collections={taxonomy.map((collection) => ({
        id: collection.id,
        name: collection.name.en,
        visible: collection.visible,
        categories: collection.categories.map((category) => ({ id: category.id, name: category.name.en, visible: category.visible })),
      }))}
      staff={{ id: staff.id, name: staff.name, role: staff.role }}
    />
  );
}

/** Holds the place of the editor while the product is read. */
function Loading() {
  return (
    <div className="max-w-(--container-text)">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="mt-4 h-9 w-full max-w-(--container-form)" />
      <Skeleton className="mt-6 h-24 w-full rounded-(--radius-card)" />
      <Skeleton className="mt-8 h-6 w-32" />
      <Skeleton className="mt-4 h-11 w-full" />
      <Skeleton className="mt-4 h-11 w-full" />
      <Skeleton className="mt-4 h-32 w-full" />
    </div>
  );
}
