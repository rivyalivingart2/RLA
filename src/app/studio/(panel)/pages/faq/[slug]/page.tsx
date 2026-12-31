import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/studio/action-form";
import { StudioHeading } from "@/components/studio/studio-shell";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { getDb } from "@/db/client";
import { loadFaqs } from "@/features/content/load";
import { updateFaqAction } from "@/features/content/studio-actions";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Edit a question" };

export default async function StudioFaqPage({ params }: PageProps<"/studio/pages/faq/[slug]">) {
  await requireStaff();
  const { slug } = await params;
  const faq = (await loadFaqs(getDb())).find((item) => item.slug === slug);
  if (!faq) notFound();
  return (
    <>
      <p className="mb-2 text-(length:--text-small)">
        <Link href="/studio/pages?kind=faq" className="link-underline text-muted hover:text-accent-strong">
          Questions
        </Link>
      </p>
      <StudioHeading title="Edit a question" note={`Status: ${faq.status}. Saving changes the wording only; publishing is done from the list.`} />
      <ActionForm action={updateFaqAction} submit="Save" className="flex max-w-(--container-text) flex-col gap-5">
        <input type="hidden" name="slug" value={faq.slug} />
        <Field label="Question" required>
          <Input name="question" defaultValue={faq.question.en} maxLength={300} />
        </Field>
        <Field label="Answer" hint="Leave an empty line between paragraphs." required>
          <Textarea name="answer" defaultValue={faq.answer.en} rows={10} maxLength={4000} />
        </Field>
      </ActionForm>
    </>
  );
}
