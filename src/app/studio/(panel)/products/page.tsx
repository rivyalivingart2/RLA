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
  return <Placeholder title="Products" note="Add, edit, price and hide products." />;
}
