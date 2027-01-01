import type { Metadata } from "next";
import { Suspense } from "react";
import { ContentNav } from "@/components/studio/content/content-nav";
import { SectionsList, type SectionRow } from "@/components/studio/home/sections-list";
import { StudioHeading } from "@/components/studio/studio-shell";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { getHomeRecords } from "@/features/content/records";
import { eachTexts, type HomeSectionKey } from "@/features/home/sections";
import { listHomeSections } from "@/features/home/studio";
import { getDictionary } from "@/i18n/dictionaries";
import { requireStaff } from "@/lib/auth/session";

const title = "Home page";

export const metadata: Metadata = { title };

/** The sections of the home page in their order. The owner moves, hides and shows them here; the words and pictures of each are on a page of its own. */
export default function StudioHomeSectionsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const staff = await requireStaff();
  const db = getDb();
  const [sections, records] = await Promise.all([listHomeSections(db, staff), getHomeRecords(db, staff)]);
  const owner = staff.role === "owner";

  const wordsOf = (key: HomeSectionKey) => Object.fromEntries(Object.entries(records.find((record) => record.id === key)?.published.texts ?? {}).map(([name, text]) => [name, text.en]));
  const slogan = sections.some(({ key, visible, waitsFor }) => key === "creations" && visible && !waitsFor) ? wordsOf("creations") : undefined;
  const rows: SectionRow[] = sections.map(({ key, name, visible, canMove, hasDraft, draftBy, waitsFor }) => {
    const words = key === "each" ? eachTexts(wordsOf(key), slogan, getDictionary("en")) : wordsOf(key);
    return { key, name, visible, canArrange: canMove, hasDraft, draftBy, waitsFor, heading: [words.heading, words.accent].filter(Boolean).join(" ") };
  });

  return (
    <>
      <StudioHeading
        title={title}
        note={
          owner
            ? "The sections in the order visitors see them. Press a name to change its words and pictures. Moving, hiding and showing a section is saved at once."
            : "The sections in the order visitors see them. Only the owner changes the order and hides sections. You can change the words and pictures and save them as a draft."
        }
      >
        <div>
          <a href="/studio/pages/home/preview" target="_blank" rel="noopener" className={buttonVariants({ variant: "outline" })}>
            Preview the home page
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <p className="type-caption mt-1">Shows every saved draft together.</p>
        </div>
      </StudioHeading>
      <ContentNav current="home" />
      <SectionsList sections={rows} owner={owner} />
    </>
  );
}

/** Holds the place of the heading and the list while the sections are read. */
function Loading() {
  return (
    <div>
      <p role="status" className="sr-only">
        Loading the sections
      </p>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-12 w-52" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-11 w-20" />
        <Skeleton className="h-11 w-28" />
        <Skeleton className="h-11 w-24" />
      </div>
      <div className="mt-10 flex max-w-4xl flex-col gap-3">
        {Array.from({ length: 7 }, (_, index) => (
          <Skeleton key={index} className="h-20 w-full" />
        ))}
      </div>
    </div>
  );
}
