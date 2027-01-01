import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/studio/action-form";
import { EntryCard } from "@/components/studio/entry-card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { setupAction } from "@/features/staff/actions";
import { setupIsOpen } from "@/features/staff/setup";

export const metadata: Metadata = { title: "Create the owner account" };

/** First-time setup: makes the owner account. It works once, and only while the site is private. */
export default function StudioSetupPage() {
  return (
    <EntryCard title="Create the owner account" note="This page works once. The account made here can publish, see every order and manage staff.">
      <Suspense fallback={null}>
        <Gate />
      </Suspense>
      <ActionForm action={setupAction} submit="Create the account" opensPage className="flex flex-col gap-5">
        <Field label="Your name" required>
          <Input name="name" autoComplete="name" maxLength={80} />
        </Field>
        <Field label="Login name" hint="Your email address is a good choice." required>
          <Input name="login" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={120} />
        </Field>
        <Field label="Password" hint="At least 16 characters. A few words in a row are easy to remember and hard to guess." required>
          <Input name="password" type="password" autoComplete="new-password" minLength={16} maxLength={200} />
        </Field>
        <Field label="The same password again" required>
          <Input name="again" type="password" autoComplete="new-password" maxLength={200} />
        </Field>
      </ActionForm>
    </EntryCard>
  );
}

async function Gate() {
  if (!(await setupIsOpen())) redirect("/studio/login");
  return null;
}
