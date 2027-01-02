"use client";

import Link from "next/link";
import { editorHref, nouns } from "@/components/studio/content/content-doc";
import { Thumb, type EditorPicture } from "@/components/studio/editor/thumb";
import { SaidLine } from "@/components/studio/said-line";
import { Sortable } from "@/components/studio/sortable";
import { useArranged, useSaid } from "@/components/studio/use-arranged";
import type { ConsentKind } from "@/features/content/records";
import { arrangeRecordsAction } from "@/features/content/studio-actions";
import { homeCreations } from "@/features/creations/types";
import { onHomePage } from "@/features/home/on-home-page";

/** One published creation or testimonial. */
export type ArrangedRow = {
  /** Its database id. */
  key: string;
  title: string;
  /** What helps to tell it from the others: the day it was finished, or the quote. */
  detail: string;
  cover?: { picture: EditorPicture; film: boolean };
  /** Comes first on the home page. */
  featured: boolean;
};

const keyOf = (row: ArrangedRow) => row.key;
const nameOf = (row: ArrangedRow) => row.title;

/** The published creations or testimonials in the order visitors see them. The owner moves them, and each change is saved at once. `onHome`: their section of the home page is not hidden, so those that stand in it are marked. */
export function ArrangeList({ kind, rows, onHome }: { kind: ConsentKind; rows: ArrangedRow[]; onHome: boolean }) {
  const [said, say] = useSaid();
  const { shown, arrange } = useArranged(rows, (order) => arrangeRecordsAction({ kind, order }), say);
  const marked = new Set(onHome ? homeCreations(shown, onHomePage[nouns[kind][1]]).map(keyOf) : []);

  return (
    <div className="max-w-4xl">
      <SaidLine said={said} />
      <Sortable items={shown} idOf={keyOf} nameOf={nameOf} onReorder={(next) => arrange(next.map(keyOf))} label="In the order visitors see them" itemClassName="border-b border-line bg-background py-3">
        {(row, index, controls) => (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
              <span className="w-7 shrink-0 text-muted tabular-nums">{index + 1}</span>
              {row.cover ? <Thumb picture={row.cover.picture} film={row.cover.film} sizes="56px" className="size-14" /> : null}
              <div className="min-w-0">
                <Link href={editorHref(kind, { id: row.key, slug: "" })} className="inline-flex min-h-11 items-center font-semibold wrap-anywhere underline decoration-line-strong underline-offset-4 transition-colors duration-(--duration-micro) hover:text-accent-strong hover:decoration-current">
                  {row.title}
                </Link>
                {row.detail ? <p className="line-clamp-2 text-muted">{row.detail}</p> : null}
                {marked.has(row.key) ? <p className="text-(length:--text-small) text-accent-strong">On the home page</p> : null}
              </div>
            </div>
            <div className="flex items-center max-sm:basis-full max-sm:justify-end">{controls}</div>
          </div>
        )}
      </Sortable>
    </div>
  );
}
