import type { Metadata } from "next";
import { Suspense } from "react";
import { Placeholder } from "@/components/studio/placeholder";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Products" };

export default function StudioProductsPage() {
  return (
    <Suspense fallback={null}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireStaff();
  return <Placeholder title="Products" note="Editing products, their pictures and their order questions is the next part of Studio. Until then the catalogue is as loaded." />;
}
