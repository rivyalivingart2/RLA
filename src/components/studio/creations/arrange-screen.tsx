import Link from "next/link";
import { Breadcrumbs } from "@/components/studio/breadcrumbs";
import { nouns } from "@/components/studio/content/content-doc";
import { calendarDate } from "@/components/studio/format";
import { HiddenOnHome } from "@/components/studio/home/hidden-on-home";
import { StudioHeading } from "@/components/studio/studio-shell";
import { buttonVariants } from "@/components/ui/button";
import { getDb } from "@/db/client";
import type { ConsentKind } from "@/features/content/records";
import { listCreations } from "@/features/creations/studio";
import { isHomeSectionShown } from "@/features/home/studio";
import { listTestimonials } from "@/features/testimonials/studio";
import type { Staff } from "@/lib/auth/session";
import { ArrangeList, type ArrangedRow } from "./arrange-list";
import { listHref } from "./consent-doc";
import { asThumb } from "./creation-doc";

const screens = {
  creation: { list: "Creations", title: "Order of the creations", home: "The home page shows three: first those marked Featured, then the others in this order." },
  testimonial: { list: "Testimonials", title: "Order of the testimonials", home: "The first one stands on the home page. A short one reads best there." },
} as const satisfies Record<ConsentKind, unknown>;

const isPublished = (row: { status: string }) => row.status === "published";

async function publishedRows(kind: ConsentKind, owner: Staff): Promise<ArrangedRow[]> {
  if (kind === "testimonial") return (await listTestimonials(getDb(), owner)).filter(isPublished).map((row) => ({ key: row.id, title: row.name, detail: row.quote, featured: false }));
  return (await listCreations(getDb(), owner)).filter(isPublished).map((row) => ({
    key: row.id,
    title: row.title,
    detail: row.completedOn ? `Finished on ${calendarDate(row.completedOn)}` : "",
    ...(row.cover ? { cover: { picture: asThumb(row.cover), film: Boolean(row.cover.film) } } : {}),
    featured: row.featured,
  }));
}

/** The page where the owner puts the published creations or testimonials in order. `owner` is who the page's own check let in. */
export async function ArrangeScreen({ kind, owner }: { kind: ConsentKind; owner: Staff }) {
  const { list, title, home } = screens[kind];
  const [rows, onHome] = await Promise.all([publishedRows(kind, owner), isHomeSectionShown(getDb(), owner, nouns[kind][1])]);
  return (
    <>
      <Breadcrumbs items={[{ label: list, href: listHref(kind) }, { label: "Order" }]} />
      <StudioHeading title={title} note={`Only what is published is here. Every move is saved at once, and visitors see it. What you publish later stands at the top until you move it.${onHome ? ` ${home}` : ""}`}>
        <Link href={listHref(kind)} className={buttonVariants({ variant: "outline" })}>
          Back to the list
        </Link>
      </StudioHeading>
      {onHome ? null : <HiddenOnHome />}
      {rows.length === 0 ? <p>Nothing is published yet, so there is nothing to put in order.</p> : <ArrangeList kind={kind} rows={rows} onHome={onHome} />}
    </>
  );
}
