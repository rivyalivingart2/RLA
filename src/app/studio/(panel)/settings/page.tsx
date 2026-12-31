import type { Metadata } from "next";
import { Suspense } from "react";
import { Placeholder } from "@/components/studio/placeholder";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Settings" };

export default function StudioSettingsPage() {
  return (
    <Suspense fallback={null}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireStaff();
  return <Placeholder title="Settings" note="WhatsApp number, contact details and other site settings." />;
}
