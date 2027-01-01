import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { editorRevisions, editorServer } from "@/components/studio/editor/draft-doc";
import { SectionEditor } from "@/components/studio/home/section-editor";
import { Skeleton } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { getStudioRecord, listRecordRevisions } from "@/features/content/records";
import { revisionsShown } from "@/features/editing/types";
import { arrivalRules } from "@/features/home/load";
import { homeSectionDefs, isHomeSectionKey, type HomeSectionKey } from "@/features/home/sections";
import { listHomeSections } from "@/features/home/studio";
import { sessionRules } from "@/features/staff/store";
import { requireStaff } from "@/lib/auth/session";

type Props = PageProps<"/studio/pages/home/[key]">;

export const metadata: Metadata = { title: "Edit a section of the home page" };

/** Why visitors do not see a section although it is shown: the end of the sentence "Not on the website: ...". */
const waitsFor: Partial<Record<HomeSectionKey, string>> = {
  arrivals: `fewer than ${arrivalRules.fewest} products were published in the last ${arrivalRules.days} days`,
  journal: "no article is published yet",
  creations: "no creation is published yet",
  testimonials: "no testimonial is published yet",
  instagram: "no Instagram post is shown yet",
};

/**
 * The editor of one section of the home page: its words and pictures, saved as
 * a draft that visitors do not see until the owner publishes it. Every
 * signed-in staff member may open it and save a draft.
 */
export default function SectionEditorPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Editor {...props} />
    </Suspense>
  );
}

async function Editor({ params }: Props) {
  const staff = await requireStaff();
  const { key } = await params;
  // A section that is planned but not built has nothing to edit.
  if (!isHomeSectionKey(key) || !homeSectionDefs[key].ready) notFound();

  const db = getDb();
  const [record, revisions, sections] = await Promise.all([getStudioRecord(db, staff, "home", key), listRecordRevisions(db, staff, "home", key), listHomeSections(db, staff)]);
  if (!record) notFound();
  const waiting = sections.some((section) => section.key === key && section.waitsFor);

  return (
    <SectionEditor
      // One editor for each person and section: what one person typed is never shown to another on the same computer.
      key={`${staff.id}:${key}`}
      // Visitors have had every section from the start, whether or not its words were ever published from Studio.
      section={{ ...editorServer(record), everPublished: true, key, pictures: record.pictures, ...(waiting ? { waitsFor: waitsFor[key] } : {}) }}
      revisions={editorRevisions(revisions)}
      revisionLimit={revisionsShown}
      idleMinutes={sessionRules.idle / 60_000}
      staff={{ id: staff.id, owner: staff.role === "owner" }}
    />
  );
}

/** Holds the place of the editor while the section is read. */
function Loading() {
  return (
    <div className="max-w-(--container-text)">
      <p role="status" className="sr-only">
        Loading the section
      </p>
      <Skeleton className="h-5 w-48" />
      <Skeleton className="mt-4 h-9 w-full max-w-(--container-form)" />
      <Skeleton className="mt-6 h-24 w-full rounded-(--radius-card)" />
      <Skeleton className="mt-8 h-6 w-32" />
      <Skeleton className="mt-4 h-11 w-full" />
      <Skeleton className="mt-4 h-11 w-full" />
      <Skeleton className="mt-4 h-24 w-full" />
    </div>
  );
}
