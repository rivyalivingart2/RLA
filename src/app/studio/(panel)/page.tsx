import type { Metadata } from "next";
import { Suspense } from "react";
import { Placeholder } from "@/components/studio/placeholder";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Dashboard" };

export default function StudioDashboardPage() {
  return (
    <Suspense fallback={null}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireStaff();
  return <Placeholder title="Dashboard" note="New orders, orders due soon and quick links." />;
}
