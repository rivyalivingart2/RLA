import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/studio/action-form";
import { StudioHeading } from "@/components/studio/studio-shell";
import { Checkbox } from "@/components/ui/choice";
import { Select } from "@/components/ui/input";
import { StatusLabel } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { listContent, type ContentKind, type ContentRow } from "@/features/content/studio";
import { setContentStatusAction } from "@/features/content/studio-actions";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Content" };

const kinds: { kind: ContentKind; label: string; note: string; address: (row: ContentRow) => string }[] = [
  { kind: "page", label: "Pages", note: "Our story, Process, Materials and care, and the policies.", address: (row) => (row.group === "Policy" ? `/en/policies/${row.slug}` : `/en/${row.slug}`) },
  { kind: "faq", label: "Questions", note: "Each question has its own page on the site.", address: (row) => `/en/faq/${row.slug}` },
  { kind: "post", label: "Journal", note: "Journal articles.", address: (row) => `/en/journal/${row.slug}` },
];
const display = { draft: { label: "Draft", tone: "warning" }, published: { label: "Published", tone: "success" }, hidden: { label: "Hidden", tone: "neutral" } } as const;

/** Every page, question and article with its status. The owner publishes or hides; ticking several does them together. */
export default async function StudioContentPage({ searchParams }: PageProps<"/studio/pages">) {
  const staff = await requireStaff();
  const chosen = (await searchParams).kind;
  const current = kinds.find((item) => item.kind === chosen) ?? kinds[0];
  const all = await listContent(getDb());
  const rows = all.filter((row) => row.kind === current.kind);
  const drafts = (kind: ContentKind) => all.filter((row) => row.kind === kind && row.status === "draft").length;
  const list = (
    <ul className="mt-4">
      {rows.map((row) => (
        <li key={row.slug} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-line py-1">
          {staff.role === "owner" ? (
            <Checkbox name="slug" value={row.slug} className="min-w-0 flex-1">
              <span className="block">{row.title.en}</span>
              <span className="text-(length:--text-small) text-muted">
                {row.group}, {current.address(row).slice(3)}
              </span>
            </Checkbox>
          ) : (
            <span className="min-w-0 flex-1 py-3">
              <span className="block">{row.title.en}</span>
              <span className="text-(length:--text-small) text-muted">
                {row.group}, {current.address(row).slice(3)}
              </span>
            </span>
          )}
          <span className="flex items-center gap-4 text-(length:--text-small)">
            <StatusLabel tone={display[row.status].tone}>{display[row.status].label}</StatusLabel>
            <a href={current.address(row)} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center px-1 text-muted underline-offset-4 hover:text-accent-strong hover:underline">
              View
            </a>
            {current.kind === "faq" ? (
              <Link href={`/studio/pages/faq/${row.slug}`} className="flex min-h-11 items-center px-1 text-muted underline-offset-4 hover:text-accent-strong hover:underline">
                Edit
              </Link>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <StudioHeading
        title="Content"
        note="Drafts show on the website only while it is private, marked as drafts. Once the website is open, only published items show. Editing the text of pages and articles comes with the next part of Studio; questions can be edited now."
      />
      <nav aria-label="Kind of content" className="flex gap-2 overflow-x-auto">
        {kinds.map((item) => (
          <Link
            key={item.kind}
            href={`/studio/pages?kind=${item.kind}`}
            aria-current={item.kind === current.kind ? "page" : undefined}
            className="flex min-h-11 shrink-0 items-center rounded-(--radius-button) border border-line px-4 aria-[current=page]:border-gold aria-[current=page]:text-accent-strong"
          >
            {item.label} ({drafts(item.kind)} drafts)
          </Link>
        ))}
      </nav>
      <p className="mt-4 text-(length:--text-small) text-muted">{current.note}</p>

      {staff.role === "owner" ? (
        <ActionForm action={setContentStatusAction} submit="Apply" sticky className="mt-2 flex flex-col">
          <input type="hidden" name="kind" value={current.kind} />
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <div className="w-full max-w-xs">
              <Select name="status" defaultValue="published" aria-label="What to do with the ticked items">
                <option value="published">Publish the ticked items</option>
                <option value="hidden">Hide the ticked items</option>
                <option value="draft">Return the ticked items to draft</option>
              </Select>
            </div>
            <Checkbox name="all" value="yes">
              Every item in this list ({rows.length})
            </Checkbox>
          </div>
          {list}
        </ActionForm>
      ) : (
        list
      )}
    </>
  );
}
