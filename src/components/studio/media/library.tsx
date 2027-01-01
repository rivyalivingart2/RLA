"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { counted } from "@/components/studio/format";
import { Button } from "@/components/ui/button";
import { isNarrowed, searchAnswered, searchSent, wholeLibrary, writeMediaView, type MediaView, type SearchBox } from "@/features/media/list-view";
import { cn } from "@/lib/utils";
import { LibraryFilters } from "./library-filters";
import { LibraryUploads } from "./library-uploads";
import { gridClasses, MediaTile, type LibraryItem } from "./media-tile";
import type { Storage } from "./storage-line";

type LibraryProps = {
  /** The items of this page of the library, newest first. */
  items: LibraryItem[];
  /** How many match on all pages together. */
  total: number;
  pages: number;
  /** What the address asked for, and these items answer. */
  view: MediaView;
  storage: Storage;
  /** The person who is logged in. */
  staffId: string;
};

/** How long the typing has to pause before the library is searched. */
const typingPause = 400;

/**
 * The photo and video library: the place to add files, the search and the
 * filters, and the items as a grid. The server finds the items, one page at a
 * time; what was asked for stands in the address. The files being added live
 * in a part of their own, which another page or filter does not disturb.
 */
export function Library({ items, total, pages, view, storage, staffId }: LibraryProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [busy, startLooking] = useTransition();
  // A filter shows as chosen straight away; the items follow when the server has answered.
  const [shown, setShown] = useOptimistic(view);
  const grid = useRef<HTMLDivElement>(null);

  const [box, setBox] = useState<SearchBox>({ typed: view.q, seen: view.q, asked: [] });
  const answered = searchAnswered(box, view.q);
  if (answered !== box) setBox(answered);
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(wait.current), []);

  function show(next: MediaView) {
    clearTimeout(wait.current);
    const text = writeMediaView(next);
    if (text === writeMediaView(shown)) return;
    setBox((before) => searchSent(before, next.q));
    startLooking(() => {
      setShown(next);
      router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
    });
  }
  /** A new search or filter starts again at page 1, with the words as they stand in the box. */
  const change = (part: Partial<MediaView>) => {
    if (part.q !== undefined) setBox((before) => ({ ...before, typed: part.q ?? "" }));
    show({ ...shown, q: box.typed, ...part, page: 1 });
  };
  const type = (typed: string) => {
    setBox((before) => ({ ...before, typed }));
    clearTimeout(wait.current);
    wait.current = setTimeout(() => show({ ...shown, q: typed, page: 1 }), typingPause);
  };
  const turnTo = (page: number) => {
    if (page < 1 || page > pages) return;
    show({ ...shown, page });
    // The new page starts at its first item.
    if (grid.current && grid.current.getBoundingClientRect().top < 0) grid.current.scrollIntoView();
  };

  const count = counted(total, "item", "items");
  const nothing = isNarrowed(view) ? "Nothing matches. Try fewer words, or take a filter away." : "The library is empty. Choose files above to add the first ones.";

  return (
    <div className="flex flex-col gap-6">
      <LibraryUploads staffId={staffId} view={view} storage={storage} onShowUnused={() => change({ ...wholeLibrary, source: "upload", use: "unused" })} />

      <LibraryFilters view={shown} typed={box.typed} onType={type} onChange={change} total={busy ? undefined : total} />

      <div ref={grid} className="flex scroll-mt-4 flex-col gap-3" aria-busy={busy || undefined}>
        <p className="text-muted">{busy ? "Looking…" : total === 0 ? nothing : pages > 1 ? `${count}, page ${view.page} of ${pages}` : count}</p>
        <Announcer message={total === 0 ? nothing : `${count}, page ${view.page} of ${pages}.`} />
        {items.length > 0 ? (
          <ul role="list" aria-label="Photos and videos" className={cn(gridClasses, "transition-opacity duration-(--duration-component)", busy && "opacity-50")}>
            {items.map((item) => (
              <li key={item.id}>
                <MediaTile item={item} />
              </li>
            ))}
          </ul>
        ) : null}
        {pages > 1 ? (
          <nav aria-label="Pages of the library" className="flex flex-wrap items-center justify-between gap-3 pt-3">
            <p className="text-muted">
              Page {view.page} of {pages}
            </p>
            <div className="flex gap-2">
              {/* A button at the end of the pages keeps the focus: it is marked as unavailable instead of being switched off. */}
              <Button variant="outline" size="sm" className="min-h-11" aria-disabled={shown.page <= 1} onClick={() => turnTo(shown.page - 1)}>
                Previous
              </Button>
              <Button variant="outline" size="sm" className="min-h-11" aria-disabled={shown.page >= pages} onClick={() => turnTo(shown.page + 1)}>
                Next
              </Button>
            </div>
          </nav>
        ) : null}
      </div>
    </div>
  );
}

/** Tells a screen reader how many items there are, a moment after it settles. Nothing is read out when the page opens. */
function Announcer({ message }: { message: string }) {
  const [said, setSaid] = useState(message);
  useEffect(() => {
    const timer = setTimeout(() => setSaid(message), 700);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <p role="status" className="sr-only">
      {said}
    </p>
  );
}
