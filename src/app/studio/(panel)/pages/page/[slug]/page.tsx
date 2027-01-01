import type { Metadata } from "next";
import { Suspense } from "react";
import { EditorSkeleton } from "@/components/studio/content/editor-skeleton";
import { menuName, openPage } from "@/components/studio/content/open-record";
import { PageEditor } from "@/components/studio/content/page-editor";
import { editorRevisions, editorServer } from "@/components/studio/editor/draft-doc";
import { getDb } from "@/db/client";
import { listRecordRevisions } from "@/features/content/records";
import { revisionsShown } from "@/features/editing/types";
import { sessionRules } from "@/features/staff/store";
import { requireStaff } from "@/lib/auth/session";

type Props = PageProps<"/studio/pages/page/[slug]">;

export const metadata: Metadata = { title: "Edit page" };

/** The editor of an information page or a policy. Every signed-in staff member may open it and save a draft; only the owner publishes. */
export default function StudioPageEditorPage(props: Props) {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <Editor {...props} />
    </Suspense>
  );
}

async function Editor({ params }: Props) {
  const staff = await requireStaff();
  const page = await openPage(staff, (await params).slug);
  const revisions = await listRecordRevisions(getDb(), staff, "page", page.id);

  return (
    <PageEditor
      // One editor for each person and page: what one person typed is never shown to another on the same computer.
      key={`${staff.id}:${page.id}`}
      page={{ id: page.id, slug: page.slug, pageKind: page.pageKind, menuName: menuName(page.slug), ...editorServer(page) }}
      pictures={page.pictures}
      revisions={editorRevisions(revisions)}
      revisionLimit={revisionsShown}
      idleMinutes={sessionRules.idle / 60_000}
      staffId={staff.id}
      owner={staff.role === "owner"}
    />
  );
}
