import type { Metadata } from "next";
import { Suspense } from "react";
import { Placeholder } from "@/components/studio/placeholder";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Photos and videos" };

export default function StudioMediaPage() {
  return (
    <Suspense fallback={null}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireStaff();
  return <Placeholder title="Photos and videos" note="The photo and video library is the next part of Studio." />;
}
