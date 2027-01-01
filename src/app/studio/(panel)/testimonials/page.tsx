import type { Metadata } from "next";
import { Suspense } from "react";
import { ContentSkeleton } from "@/components/studio/content/content-screen";
import { ConsentScreen } from "@/components/studio/creations/consent-screen";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Testimonials" };

/** Every testimonial with its status, to search and open. The owner can also publish or hide several at once. */
export default function StudioTestimonialsPage() {
  return (
    <Suspense fallback={<ContentSkeleton parts={false} />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  return <ConsentScreen kind="testimonial" staff={await requireStaff()} />;
}
