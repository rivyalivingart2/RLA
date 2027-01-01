import { Plus } from "lucide-react";
import Link from "next/link";
import { DeletedNote } from "@/components/studio/deleted-note";
import { dateTime } from "@/components/studio/format";
import { StudioHeading } from "@/components/studio/studio-shell";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { websitePath } from "@/features/content/docs";
import { listDeletedFaqs, listRecords, type ListedKind, type StudioRecordRow } from "@/features/content/records";
import type { Staff } from "@/lib/auth/session";
import { siteConfig } from "@/lib/site-config";
import { ContentNav } from "./content-nav";
import { ContentTable } from "./content-table";
import type { ContentRow } from "./content-view";
import { DeletedQuestions } from "./deleted-questions";
import { menuName } from "./open-record";

const screens = {
  page: { title: "Pages", nav: "pages", one: "a page", add: undefined },
  post: { title: "Journal", nav: "journal", one: "an article", add: { label: "New article", href: "/studio/pages/journal/new" } },
  faq: { title: "Questions", nav: "questions", one: "a question", add: { label: "New question", href: "/studio/pages/questions/new" } },
} as const satisfies Record<ListedKind, unknown>;

/** The order the website shows articles in: the one published last first, then those never published in the order they were started. */
const websiteOrder = (rows: StudioRecordRow[]) => [...rows].sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0));

const asRow = (row: StudioRecordRow): ContentRow => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  menuName: row.kind === "page" ? menuName(row.slug) : undefined,
  topics: row.kind === "page" ? [row.pageKind === "policy" ? "Policy" : "Information"] : row.topics,
  status: row.status,
  version: row.version,
  hasDraft: row.hasDraft,
  changed: dateTime(row.updatedAt),
  changedAt: row.updatedAt.getTime(),
  published: row.publishedAt ? dateTime(row.publishedAt) : "",
  publishedAt: row.publishedAt?.getTime() ?? null,
  path: websitePath(row.kind, row.slug, row.pageKind),
});

/** One list of the Content area: the pages, the journal or the questions. `staff` is who the page's own check let in. */
export async function ContentScreen({ kind, staff }: { kind: ListedKind; staff: Staff }) {
  const { title, nav, one, add } = screens[kind];
  const db = getDb();
  const [records, deleted] = await Promise.all([listRecords(db, staff, kind), kind === "faq" ? listDeletedFaqs(db, staff) : []]);
  const owner = staff.role === "owner";
  const drafts = siteConfig.indexable ? "" : " While the website is private, drafts show on it too, marked as drafts.";

  return (
    <>
      <StudioHeading title={title} note={`Open ${one} to edit it. ${owner ? "Tick several to publish or hide them together." : `Only the owner publishes${kind === "faq" ? ", hides and deletes" : " and hides"}.`}${drafts}`}>
        {add ? (
          <Link href={add.href} className={buttonVariants()}>
            <Plus aria-hidden="true" />
            {add.label}
          </Link>
        ) : null}
      </StudioHeading>
      <ContentNav current={nav} />
      {kind === "page" ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-2 text-(length:--text-small)">
          <p className="text-muted">The home page is not in this list, because it is made of sections.</p>
          <Link href="/studio/pages/home" className="flex min-h-11 items-center text-accent-strong underline underline-offset-4">
            Open the sections of the home page
          </Link>
        </div>
      ) : null}
      {kind === "faq" ? <DeletedNote list="/studio/pages/questions" className="mt-4" /> : null}
      <ContentTable kind={kind} rows={(kind === "post" ? websiteOrder(records) : records).map(asRow)} canPublish={owner} />
      <DeletedQuestions questions={deleted} />
    </>
  );
}

/** Holds the place of a list while it is read. `parts`: with the row of links between the parts of Content. */
export function ContentSkeleton({ parts = true }: { parts?: boolean }) {
  return (
    <div>
      <p role="status" className="sr-only">
        Loading the list
      </p>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-12 w-40" />
      </div>
      {parts ? (
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-11 w-24" />
          ))}
        </div>
      ) : null}
      <Skeleton className="mt-6 h-12 w-full" />
      <div className="mt-6 flex flex-col gap-3">
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </div>
    </div>
  );
}
