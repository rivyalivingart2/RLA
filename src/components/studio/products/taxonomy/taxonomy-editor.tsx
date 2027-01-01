"use client";

import { useCallback, useRef, useState } from "react";
import { LeaveGuard } from "@/components/studio/leave-guard";
import type { TaxonomyCollection } from "@/features/products/taxonomy";
import { reorderCollectionsAction } from "@/features/products/taxonomy-actions";
import { CollectionSection } from "./collection-section";
import { UnsavedContext } from "./save-form";
import { useReorder } from "./use-reorder";

/**
 * The owner's screen: the collections in order, each with its own fields, its
 * categories and a form that adds a category. Nothing here deletes anything.
 * Each form is saved by its own button, so the page asks before it is left
 * while any of them holds something that is not saved.
 */
export function TaxonomyEditor({ collections }: { collections: TaxonomyCollection[] }) {
  const { shown, note, move } = useReorder(
    collections,
    (collection) => collection.name.en,
    (ids) => reorderCollectionsAction({ ids }),
  );

  const forms = useRef<HTMLDivElement>(null);
  const [unsaved, setUnsaved] = useState<ReadonlySet<string>>(new Set());
  const report = useCallback((form: string, isUnsaved: boolean) => {
    setUnsaved((before) => {
      const next = new Set(before);
      if (isUnsaved) next.add(form);
      else next.delete(form);
      return next;
    });
  }, []);

  return (
    // A moved row or collection is kept in place by the list itself (see useReorder), so the browser must not shift the page as well.
    <div ref={forms} className="mt-6 max-w-(--container-wide) [overflow-anchor:none]">
      <p role="status" className="sr-only">
        {note.text}
      </p>
      <UnsavedContext value={report}>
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
      </UnsavedContext>
      <LeaveGuard active={unsaved.size > 0} own={forms} />
    </div>
  );
}
