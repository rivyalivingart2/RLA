import type { Metadata } from "next";
import { Suspense } from "react";
import { ContentSkeleton } from "@/components/studio/content/content-screen";
import { ArrangeScreen } from "@/components/studio/creations/arrange-screen";
import { requireOwner } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Order of the creations" };

/** The published creations in the order of the gallery, for the owner to move. */
export default function StudioCreationsOrderPage() {
  return (
    <Suspense fallback={<ContentSkeleton parts={false} />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  return <ArrangeScreen kind="creation" owner={await requireOwner()} />;
}
