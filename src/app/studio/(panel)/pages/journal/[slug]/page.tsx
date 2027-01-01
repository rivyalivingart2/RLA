import type { Metadata } from "next";
import { Suspense } from "react";
import { ArticleEditor } from "@/components/studio/content/article-editor";
import { EditorSkeleton } from "@/components/studio/content/editor-skeleton";
import { openRecord } from "@/components/studio/content/open-record";
import { editorRevisions, editorServer } from "@/components/studio/editor/draft-doc";
import { getDb } from "@/db/client";
import { listRecordRevisions, listTopics } from "@/features/content/records";
import { revisionsShown } from "@/features/editing/types";
import { sessionRules } from "@/features/staff/store";
import { requireStaff } from "@/lib/auth/session";

type Props = PageProps<"/studio/pages/journal/[slug]">;

export const metadata: Metadata = { title: "Edit article" };

/** The editor of a journal article. Every signed-in staff member may open it and save a draft; only the owner publishes. */
export default function StudioArticlePage(props: Props) {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <Editor {...props} />
    </Suspense>
  );
}

async function Editor({ params }: Props) {
  const staff = await requireStaff();
  const article = await openRecord(staff, "post", (await params).slug);
  const db = getDb();
  const [revisions, topics] = await Promise.all([listRecordRevisions(db, staff, "post", article.id), listTopics(db, staff, "post")]);

  return (
    <ArticleEditor
      // One editor for each person and article: what one person typed is never shown to another on the same computer.
      key={`${staff.id}:${article.id}`}
      article={{ id: article.id, slug: article.slug, ...editorServer(article) }}
      pictures={article.pictures}
      topics={topics}
      revisions={editorRevisions(revisions)}
      revisionLimit={revisionsShown}
      idleMinutes={sessionRules.idle / 60_000}
      staffId={staff.id}
      owner={staff.role === "owner"}
    />
  );
}
