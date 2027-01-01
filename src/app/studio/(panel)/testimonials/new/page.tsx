import type { Metadata } from "next";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/studio/breadcrumbs";
import { FormSkeleton } from "@/components/studio/content/form-skeleton";
import { StudioHeading } from "@/components/studio/studio-shell";
import { NewTestimonial } from "@/components/studio/testimonials/new-testimonial";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "New testimonial" };

/** Starts a testimonial with the customer's words and name. That makes a draft and opens the editor, where the permission is added. */
export default function StudioNewTestimonialPage() {
  return (
    <Suspense fallback={<FormSkeleton fields={2} />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const staff = await requireStaff();
  return (
    <>
      <Breadcrumbs items={[{ label: "Testimonials", href: "/studio/testimonials" }, { label: "New testimonial" }]} />
      <StudioHeading title="New testimonial" note={`It starts as a draft. Visitors do not see it until ${staff.role === "owner" ? "you publish it" : "the owner publishes it"}. Where the words come from and the customer's permission are added in the editor, which opens next.`} />
      <NewTestimonial />
    </>
  );
}
