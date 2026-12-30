import { Suspense } from "react";
import { StudioShell } from "@/components/studio/studio-shell";
import { requireStaff } from "@/lib/auth/session";

/**
 * Frame for the private Studio pages. This layout does not protect the pages
 * by itself: every page under (panel) also calls requireStaff() before it
 * renders anything.
 */
export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  return <StudioShell staff={staff}>{children}</StudioShell>;
}
