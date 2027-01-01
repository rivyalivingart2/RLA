import type { Metadata } from "next";
import { Suspense } from "react";
import { EditorSkeleton } from "@/components/studio/content/editor-skeleton";
import { openRecord } from "@/components/studio/content/open-record";
import { QuestionEditor } from "@/components/studio/content/question-editor";
import { editorRevisions, editorServer } from "@/components/studio/editor/draft-doc";
import { getDb } from "@/db/client";
import { listPolicies, listRecordRevisions, listTopics } from "@/features/content/records";
import { revisionsShown } from "@/features/editing/types";
import { sessionRules } from "@/features/staff/store";
import { requireStaff } from "@/lib/auth/session";

type Props = PageProps<"/studio/pages/questions/[slug]">;

export const metadata: Metadata = { title: "Edit question" };

/** The editor of a question with its answer. Every signed-in staff member may open it and save a draft; only the owner publishes and deletes. */
export default function StudioQuestionPage(props: Props) {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <Editor {...props} />
    </Suspense>
  );
}

async function Editor({ params }: Props) {
  const staff = await requireStaff();
  const question = await openRecord(staff, "faq", (await params).slug);
  const db = getDb();
  const [revisions, topics, policies] = await Promise.all([listRecordRevisions(db, staff, "faq", question.id), listTopics(db, staff, "faq"), listPolicies(db, staff)]);

  return (
    <QuestionEditor
      // One editor for each person and question: what one person typed is never shown to another on the same computer.
      key={`${staff.id}:${question.id}`}
      question={{ id: question.id, slug: question.slug, ...editorServer(question) }}
      topics={topics}
      policies={policies}
      revisions={editorRevisions(revisions)}
      revisionLimit={revisionsShown}
      idleMinutes={sessionRules.idle / 60_000}
      owner={staff.role === "owner"}
    />
  );
}
