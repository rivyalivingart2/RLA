import { ArrowUpDown, Plus } from "lucide-react";
import Link from "next/link";
import { nouns } from "@/components/studio/content/content-doc";
import { ContentTable } from "@/components/studio/content/content-table";
import type { ContentRow } from "@/components/studio/content/content-view";
import { DeletedNote } from "@/components/studio/deleted-note";
import { calendarDate, dateTime } from "@/components/studio/format";
import { PrivacyNote } from "@/components/studio/instagram/privacy-note";
import { StudioHeading } from "@/components/studio/studio-shell";
import { buttonVariants } from "@/components/ui/button";
import { getDb, type Db } from "@/db/client";
import { websitePath } from "@/features/content/docs";
import type { ConsentKind } from "@/features/content/records";
import { consentPrivacy } from "@/features/creations/consent";
import { consentMissingInPrivacy, listCreations, type StudioCreationRow } from "@/features/creations/studio";
import { isHomeSectionShown } from "@/features/home/studio";
import { listTestimonials, type StudioTestimonialRow } from "@/features/testimonials/studio";
import type { Staff } from "@/lib/auth/session";
import { listHref, markedOnHome } from "./consent-doc";
import { asThumb } from "./creation-doc";

/** What each of the two lists says. Words only: no example of a piece, a customer or a quote stands here or anywhere in Studio. */
const screens = {
  creation: {
    title: "Creations",
    note: "Finished pieces, shown with real photographs.",
    home: "Up to three stand on the home page: those marked Featured first, then the others in this order.",
    add: "New creation",
    empty: "No creations yet.",
    belongs: "Here you show finished pieces. For each you need at least one real photograph and the customer's permission to show it.",
  },
  testimonial: {
    title: "Testimonials",
    note: "What customers said, in the order visitors see it.",
    home: "The first published one stands on the home page, and a short one reads best there.",
    add: "New testimonial",
    empty: "No testimonials yet.",
    belongs: "Here you show what customers said, in their own words. For each you need the customer's permission to show the words and the name.",
  },
} as const satisfies Record<ConsentKind, unknown>;

const asRow = (kind: ConsentKind, row: StudioCreationRow | StudioTestimonialRow, title: string) => ({
  id: row.id,
  slug: row.slug,
  title,
  topics: [],
  status: row.status,
  version: row.version,
  hasDraft: row.hasDraft,
  changed: dateTime(row.updatedAt),
  changedAt: row.updatedAt.getTime(),
  published: row.publishedAt ? dateTime(row.publishedAt) : "",
  publishedAt: row.publishedAt?.getTime() ?? null,
  path: websitePath(kind, row.slug),
});

/** The lines of a list, in the order of the website. */
const readRows: Record<ConsentKind, (db: Db, staff: Staff) => Promise<ContentRow[]>> = {
  creation: async (db, staff) =>
    (await listCreations(db, staff)).map((row) => ({
      ...asRow("creation", row, row.title),
      ...(row.cover ? { cover: { picture: asThumb(row.cover), film: Boolean(row.cover.film) } } : {}),
      ...(row.completedOn ? { finished: calendarDate(row.completedOn), finishedOn: row.completedOn } : {}),
      featured: row.featured,
    })),
  testimonial: async (db, staff) =>
    (await listTestimonials(db, staff)).map((row) => ({ ...asRow("testimonial", row, row.name), quote: row.quote, ...(row.rating ? { stars: row.rating } : {}) })),
};

/** The list of creations or of testimonials. `staff` is who the page's own check let in. */
export async function ConsentScreen({ kind, staff }: { kind: ConsentKind; staff: Staff }) {
  const { title, note, home, add, empty, belongs } = screens[kind];
  const [one, many] = nouns[kind];
  const list = listHref(kind);
  const db = getDb();
  const owner = staff.role === "owner";
  const [listed, onHome, privacy] = await Promise.all([readRows[kind](db, staff), isHomeSectionShown(db, staff, many), owner ? consentMissingInPrivacy(db, staff) : null]);
  const rows = onHome ? markedOnHome(kind, listed) : listed;
  const published = rows.filter((row) => row.status === "published").length;
  const jobs = owner ? "Tick several to publish or hide them together." : `Only the owner publishes, hides, orders and deletes ${many}.`;
  const start = (
    <Link href={`${list}/new`} className={buttonVariants()}>
      <Plus aria-hidden="true" />
      {add}
    </Link>
  );

  if (rows.length === 0) {
    return (
      <>
        <StudioHeading title={title} />
        <DeletedNote list={list} className="mb-6" />
        <div className="flex max-w-(--container-form) flex-col items-start gap-4">
          <h2 className="type-studio-heading">{empty}</h2>
          <p>{belongs}</p>
          {start}
          <p className="type-caption">
            The website shows nothing of this yet. Its page, the link in the menu and the section of the home page appear by themselves with the first {one} {owner ? "you publish" : "the owner publishes"}.
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <StudioHeading title={title} note={[note, ...(onHome ? [home] : []), jobs].join(" ")}>
        <div className="flex flex-wrap gap-2">
          {owner && published > 1 ? (
            <Link href={`${list}/order`} className={buttonVariants({ variant: "outline" })}>
              <ArrowUpDown aria-hidden="true" />
              Change the order
            </Link>
          ) : null}
          {start}
        </div>
      </StudioHeading>
      <DeletedNote list={list} />
      {privacy ? <PrivacyNote pageId={privacy.pageId} sentences={consentPrivacy} missing="The privacy page does not say yet that you show customers' words and photographs with their permission." /> : null}
      <ContentTable kind={kind} rows={rows} canPublish={owner} />
    </>
  );
}
