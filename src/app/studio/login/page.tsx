import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/studio/action-form";
import { EntryCard } from "@/components/studio/entry-card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { logInAction } from "@/features/staff/actions";
import { setupIsOpen } from "@/features/staff/setup";
import { getCurrentStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Log in" };

export default function StudioLoginPage({ searchParams }: PageProps<"/studio/login">) {
  return (
    <EntryCard title="Log in">
      <Suspense fallback={null}>
        <Before searchParams={searchParams} />
      </Suspense>
      <ActionForm action={logInAction} submit="Log in" opensPage className="flex flex-col gap-5">
        <Field label="Login name" required>
          <Input name="login" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={120} />
        </Field>
        <Field label="Password" required>
          <Input name="password" type="password" autoComplete="current-password" maxLength={200} />
        </Field>
      </ActionForm>
      <p className="mt-6 text-(length:--text-small) text-muted">Forgot your password? Ask the owner for a new password link.</p>
    </EntryCard>
  );
}

/** Sends someone already logged in onward, and shows the notices that depend on the request. */
async function Before({ searchParams }: Pick<PageProps<"/studio/login">, "searchParams">) {
  if (await getCurrentStaff()) redirect("/studio");
  const created = (await searchParams).created === "1";
  const setup = await setupIsOpen();
  return (
    <>
      {created ? <Notice tone="success" title="Your password is set. Log in with it." className="mb-5" /> : null}
      {setup ? (
        <Notice tone="info" title="No account exists yet." className="mb-5">
          <Link href="/studio/setup" className="link-underline text-accent-strong">
            Create the owner account
          </Link>
        </Notice>
      ) : null}
    </>
  );
}
