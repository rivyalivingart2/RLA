import type { Metadata } from "next";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/studio/breadcrumbs";
import { FormSkeleton } from "@/components/studio/content/form-skeleton";
import { NewQuestion } from "@/components/studio/content/new-question";
import { StudioHeading } from "@/components/studio/studio-shell";
import { getDb } from "@/db/client";
import { listPolicies, listTopics } from "@/features/content/records";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "New question" };

/** Starts a question: its words, its answer, its topic and where the answer comes from. That makes a draft and opens the editor. */
export default function StudioNewQuestionPage() {
  return (
    <Suspense fallback={<FormSkeleton fields={4} />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const staff = await requireStaff();
  const db = getDb();
  const [topics, policies] = await Promise.all([listTopics(db, staff, "faq"), listPolicies(db, staff)]);
  return (
    <>
      <Breadcrumbs items={[{ label: "Questions", href: "/studio/pages/questions" }, { label: "New question" }]} />
      <StudioHeading title="New question" note="It starts as a draft. Visitors do not see it until the owner publishes it. Hindi and Gujarati are added in the editor, which opens next." />
      <NewQuestion topics={topics} policies={policies} />
    </>
  );
}
