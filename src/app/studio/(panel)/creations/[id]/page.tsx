import type { Metadata } from "next";
import { Suspense } from "react";
import { EditorSkeleton } from "@/components/studio/content/editor-skeleton";
import { openRecord } from "@/components/studio/content/open-record";
import { CreationEditor } from "@/components/studio/creations/creation-editor";
import { editorRevisions, editorServer } from "@/components/studio/editor/draft-doc";
import { getDb } from "@/db/client";
import { listRecordRevisions } from "@/features/content/records";
import { listDesigns } from "@/features/creations/studio";
import { revisionsShown } from "@/features/editing/types";
import { onlyUsedBy } from "@/features/media/studio";
import { todayInIndia } from "@/features/orders/schema";
import { sessionRules } from "@/features/staff/store";
import { requireStaff } from "@/lib/auth/session";

type Props = PageProps<"/studio/creations/[id]">;

export const metadata: Metadata = { title: "Edit creation" };

/** The editor of a finished piece. Every signed-in staff member may open it and save a draft; only the owner publishes, hides and deletes. */
export default function StudioCreationPage(props: Props) {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <Editor {...props} />
    </Suspense>
  );
}

async function Editor({ params }: Props) {
  const staff = await requireStaff();
  const creation = await openRecord(staff, "creation", (await params).id);
  const db = getDb();
  const owner = staff.role === "owner";
  const [revisions, designs, left] = await Promise.all([listRecordRevisions(db, staff, "creation", creation.id), listDesigns(db, staff), owner ? onlyUsedBy(db, staff, "creation", creation.id) : []]);

  return (
    <CreationEditor
      // One editor for each person and creation: what one person typed is never shown to another on the same computer.
      key={`${staff.id}:${creation.id}`}
      creation={{ id: creation.id, slug: creation.slug, ...editorServer(creation) }}
      pictures={creation.pictures}
      designs={designs}
      left={left}
      today={todayInIndia()}
      revisions={editorRevisions(revisions)}
      revisionLimit={revisionsShown}
      idleMinutes={sessionRules.idle / 60_000}
      staffId={staff.id}
      owner={owner}
    />
  );
}
