import type { Metadata } from "next";
import { Suspense } from "react";
import { DeletedNote } from "@/components/studio/deleted-note";
import { Library } from "@/components/studio/media/library";
import { gridClasses, type LibraryItem } from "@/components/studio/media/media-tile";
import { StudioHeading } from "@/components/studio/studio-shell";
import { Skeleton } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { filtersOf, readMediaView } from "@/features/media/list-view";
import { listMedia, mediaPerPage, storageUse } from "@/features/media/studio";
import { requireStaff } from "@/lib/auth/session";
import { privateStorageCapBytes } from "@/lib/storage";

export const metadata: Metadata = { title: "Photos and videos" };

/** The photo and video library: add files, find items and open them. Every signed-in person may add. */
export default function StudioMediaPage({ searchParams }: PageProps<"/studio/media">) {
  return (
    <Suspense fallback={<LibrarySkeleton />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

/** The heading and the library, once the items that the address asks for are read. */
async function Content({ searchParams }: Pick<PageProps<"/studio/media">, "searchParams">) {
  const staff = await requireStaff();
  const db = getDb();
  let view = readMediaView(await searchParams);
  const [first, use] = await Promise.all([listMedia(db, staff, filtersOf(view)), storageUse(db, staff)]);
  let found = first;
  const pages = Math.max(1, Math.ceil(found.total / mediaPerPage));
  // An old link may ask for a page that is no longer there: the last one is shown.
  if (view.page > pages) {
    view = { ...view, page: pages };
    found = await listMedia(db, staff, filtersOf(view));
  }
  const items = found.items.map(({ id, kind, src, srcSet, alt, visualization, focalX, focalY, useCount }): LibraryItem => ({ id, kind, src, srcSet, alt, visualization, focalX, focalY, useCount }));

  return (
    <>
      <StudioHeading title="Photos and videos" note="Every picture and video of the website. Open one to change its description, or to see where it is used." />
      <DeletedNote list="/studio/media" className="mb-4" />
      <Library
        // One library for each person: what one person typed is never shown to another on the same computer.
        key={staff.id}
        items={items}
        total={found.total}
        pages={pages}
        view={view}
        storage={{ ...use, customerCapBytes: privateStorageCapBytes, owner: staff.role === "owner" }}
        staffId={staff.id}
      />
    </>
  );
}

/** Holds the place of the heading, the upload strip and the grid while the library is read. */
function LibrarySkeleton() {
  return (
    <div>
      <p role="status" className="sr-only">
        Loading the library
      </p>
      <Skeleton className="h-8 w-56" />
      <Skeleton className="mt-2 h-5 w-full max-w-(--container-form)" />
      <Skeleton className="mt-6 h-36 w-full" />
      <Skeleton className="mt-6 h-12 w-full" />
      <div className={`mt-6 ${gridClasses}`}>
        {Array.from({ length: 12 }, (_, index) => (
          <Skeleton key={index} className="aspect-square w-full" />
        ))}
      </div>
    </div>
  );
}
