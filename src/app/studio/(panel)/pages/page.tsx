import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ContentScreen, ContentSkeleton } from "@/components/studio/content/content-screen";
import { requireStaff } from "@/lib/auth/session";

type Props = PageProps<"/studio/pages">;

export const metadata: Metadata = { title: "Pages" };

/** The information pages and the policies, to open and edit. The owner can also publish or hide several at once. */
export default function StudioPagesPage(props: Props) {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ searchParams }: Props) {
  const staff = await requireStaff();
  // Questions and articles were parts of this page once: an old bookmark still finds them.
  const { kind } = await searchParams;
  if (kind === "faq") redirect("/studio/pages/questions");
  if (kind === "post") redirect("/studio/pages/journal");
  return <ContentScreen kind="page" staff={staff} />;
}
