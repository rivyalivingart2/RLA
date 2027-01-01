import type { Metadata } from "next";
import { Suspense } from "react";
import { EditorSkeleton } from "@/components/studio/content/editor-skeleton";
import { openRecord } from "@/components/studio/content/open-record";
import { editorRevisions, editorServer } from "@/components/studio/editor/draft-doc";
import { TestimonialEditor } from "@/components/studio/testimonials/testimonial-editor";
import { getDb } from "@/db/client";
import { listRecordRevisions } from "@/features/content/records";
import { revisionsShown } from "@/features/editing/types";
import { onlyUsedBy } from "@/features/media/studio";
import { todayInIndia } from "@/features/orders/schema";
import { sessionRules } from "@/features/staff/store";
import { requireStaff } from "@/lib/auth/session";

type Props = PageProps<"/studio/testimonials/[id]">;

export const metadata: Metadata = { title: "Edit testimonial" };

/** The editor of a testimonial. Every signed-in staff member may open it and save a draft; only the owner publishes, hides and deletes. */
export default function StudioTestimonialPage(props: Props) {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <Editor {...props} />
    </Suspense>
  );
}

async function Editor({ params }: Props) {
  const staff = await requireStaff();
  const testimonial = await openRecord(staff, "testimonial", (await params).id);
  const db = getDb();
  const owner = staff.role === "owner";
  const [revisions, left] = await Promise.all([listRecordRevisions(db, staff, "testimonial", testimonial.id), owner ? onlyUsedBy(db, staff, "testimonial", testimonial.id) : []]);

  return (
    <TestimonialEditor
      // One editor for each person and testimonial: what one person typed is never shown to another on the same computer.
      key={`${staff.id}:${testimonial.id}`}
      testimonial={{ id: testimonial.id, ...editorServer(testimonial) }}
      photos={testimonial.pictures}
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
