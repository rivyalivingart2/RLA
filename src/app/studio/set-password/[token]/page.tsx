import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/studio/action-form";
import { EntryCard } from "@/components/studio/entry-card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { setPasswordAction } from "@/features/staff/actions";
import { passwordLinkFor } from "@/features/staff/store";

export const metadata: Metadata = { title: "Set your password" };

/** Reached from a one-time link the owner sends: a new staff member, or someone who forgot their password. */
export default function SetPasswordPage({ params }: PageProps<"/studio/set-password/[token]">) {
  return (
    <EntryCard title="Set your password">
      <Suspense fallback={null}>
        <Form params={params} />
      </Suspense>
    </EntryCard>
  );
}

async function Form({ params }: Pick<PageProps<"/studio/set-password/[token]">, "params">) {
  const { token } = await params;
  await io();
  const link = process.env.DATABASE_URL ? await passwordLinkFor(getDb(), token) : undefined;
  if (!link) {
    return (
      <Notice tone="warning" title="This link has been used or is more than 30 minutes old.">
        Ask the owner for a new one, or{" "}
        <Link href="/studio/login" className="link-underline text-accent-strong">
          log in
        </Link>
        .
      </Notice>
    );
  }
  return (
    <ActionForm action={setPasswordAction} submit="Save my password" opensPage className="flex flex-col gap-5">
      <p className="text-(length:--text-small) text-muted">
        For {link.name || link.login}. Your login name is <strong className="text-foreground">{link.login}</strong>.
      </p>
      <input type="hidden" name="token" value={token} />
      <Field label="New password" hint="At least 16 characters. A few words in a row are easy to remember and hard to guess." required>
        <Input name="password" type="password" autoComplete="new-password" minLength={16} maxLength={200} />
      </Field>
      <Field label="The same password again" required>
        <Input name="again" type="password" autoComplete="new-password" maxLength={200} />
      </Field>
    </ActionForm>
  );
}
