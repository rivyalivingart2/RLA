import type { Metadata } from "next";
import { Suspense } from "react";
import { ContentScreen, ContentSkeleton } from "@/components/studio/content/content-screen";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Questions" };

/** Every question with its status, to search, filter and open. The owner can also publish or hide several at once. */
export default function StudioQuestionsPage() {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  return <ContentScreen kind="faq" staff={await requireStaff()} />;
}
