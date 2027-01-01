import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionForm } from "@/components/studio/action-form";
import { Breadcrumbs } from "@/components/studio/breadcrumbs";
import { FormSkeleton } from "@/components/studio/content/form-skeleton";
import { StudioHeading } from "@/components/studio/studio-shell";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { createCreationAction } from "@/features/content/studio-actions";
import { creationLimits } from "@/features/creations/doc";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "New creation" };

/** Starts a creation with its title. That makes a draft and opens the editor, where the photographs and the permission are added. */
export default function StudioNewCreationPage() {
  return (
    <Suspense fallback={<FormSkeleton fields={1} />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const staff = await requireStaff();
  return (
    <>
      <Breadcrumbs items={[{ label: "Creations", href: "/studio/creations" }, { label: "New creation" }]} />
      <StudioHeading title="New creation" note={`It starts as a draft. Visitors do not see it until ${staff.role === "owner" ? "you publish it" : "the owner publishes it"}. The photographs and the customer's permission are added in the editor, which opens next.`} />
      <ActionForm action={createCreationAction} submit="Start the creation" opensPage className="flex max-w-(--container-form) flex-col gap-5">
        <Field label="Title in English" hint="What the piece is, as a visitor would say it. The page address is made from it. Both can be changed in the editor." required>
          <Input name="title" minLength={2} maxLength={creationLimits.title} autoComplete="off" />
        </Field>
      </ActionForm>
    </>
  );
}
