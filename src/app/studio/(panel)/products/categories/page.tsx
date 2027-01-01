import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductsNav } from "@/components/studio/products/products-nav";
import { TaxonomyEditor } from "@/components/studio/products/taxonomy/taxonomy-editor";
import { TaxonomyReadOnly } from "@/components/studio/products/taxonomy/taxonomy-read-only";
import { TaxonomySkeleton } from "@/components/studio/products/taxonomy/taxonomy-skeleton";
import { StudioHeading } from "@/components/studio/studio-shell";
import { getDb } from "@/db/client";
import { listTaxonomy } from "@/features/products/taxonomy";
import { requireStaff } from "@/lib/auth/session";

const title = "Collections and categories";

export const metadata: Metadata = { title };

/** Said under the heading. Hiding is the only way to take something off the website here, so the owner is told what it does. */
const notes = {
  owner: "Hiding a category or a collection hides its products from the website. Nothing is deleted: tick “Shown on the website” again and they are back. A name left empty in Hindi or Gujarati is shown in English.",
  staff: "Only the owner changes collections and categories. This is how they are set now. A hidden one keeps its products off the website; nothing is deleted.",
} as const;

/**
 * The three collections and the categories inside them. The owner renames,
 * describes, hides, shows and reorders them and adds categories; staff see
 * the same screen as plain text.
 */
export default function StudioCategoriesPage() {
  return (
    <Suspense fallback={<TaxonomySkeleton title={title} />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const staff = await requireStaff();
  const collections = await listTaxonomy(getDb(), staff);
  const owner = staff.role === "owner";

  return (
    <>
      <StudioHeading title={title} note={notes[owner ? "owner" : "staff"]} />
      <ProductsNav current="categories" />
      {collections.length === 0 ? (
        <p className="mt-8 text-muted">No collections were found. They are made when the database is set up.</p>
      ) : owner ? (
        <TaxonomyEditor collections={collections} />
      ) : (
        <TaxonomyReadOnly collections={collections} />
      )}
    </>
  );
}
