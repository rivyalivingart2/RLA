"use client";

import type { TaxonomyCollection } from "@/features/products/taxonomy";
import { reorderCollectionsAction } from "@/features/products/taxonomy-actions";
import { CollectionSection } from "./collection-section";
import { useReorder } from "./use-reorder";

/**
 * The owner's screen: the collections in order, each with its own fields, its
 * categories and a form that adds a category. Nothing here deletes anything.
 */
export function TaxonomyEditor({ collections }: { collections: TaxonomyCollection[] }) {
  const { shown, note, move } = useReorder(
    collections,
    (collection) => collection.name.en,
    (ids) => reorderCollectionsAction({ ids }),
  );

  return (
    // A moved row or collection is kept in place by the list itself (see useReorder), so the browser must not shift the page as well.
    <div className="mt-6 max-w-(--container-wide) [overflow-anchor:none]">
      <p role="status" className="sr-only">
        {note.text}
      </p>
      {shown.map((collection, index) => (
        <CollectionSection
          key={collection.id}
          collection={collection}
          collections={shown}
          first={index === 0}
          last={index === shown.length - 1}
          note={note.about === collection.id ? note : undefined}
          onMove={(by, button) => move(collection.id, by, button)}
        />
      ))}
    </div>
  );
}
