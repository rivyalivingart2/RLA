import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionForm } from "@/components/studio/action-form";
import { Breadcrumbs } from "@/components/studio/breadcrumbs";
import { FormSkeleton } from "@/components/studio/content/form-skeleton";
import { StudioHeading } from "@/components/studio/studio-shell";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { contentLimits } from "@/features/content/docs";
import { createPostAction } from "@/features/content/studio-actions";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "New article" };

/** Starts an article with its title. That makes a draft and opens the editor. */
export default function StudioNewArticlePage() {
  return (
    <Suspense fallback={<FormSkeleton fields={1} />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireStaff();
  return (
    <>
      <Breadcrumbs items={[{ label: "Journal", href: "/studio/pages/journal" }, { label: "New article" }]} />
      <StudioHeading title="New article" note="It starts as a draft. Visitors do not see it until the owner publishes it." />
      <ActionForm action={createPostAction} submit="Start the article" opensPage className="flex max-w-(--container-form) flex-col gap-5">
        <Field label="Title in English" hint="The page address is made from it. Both can be changed in the editor." required>
          <Input name="title" maxLength={contentLimits.title} autoComplete="off" />
        </Field>
      </ActionForm>
    </>
  );
}
