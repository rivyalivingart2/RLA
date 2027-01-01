/**
 * What the photo and video library of Studio shows: the search, the filters
 * and the page a person chose, as they are written in the address. The
 * library is searched on the server, a page at a time. Plain code, so the
 * browser can use it and it is tested.
 */
import { storableText } from "@/lib/text";
import type { MediaKind } from "./rules";
import type { MediaFilters, MediaItem } from "./studio";

/** What the person asked to see. All of it is kept in the address. An empty text means "every one". */
export type MediaView = {
  q: string;
  kind: MediaKind | "";
  /** Added in Studio, or one of the website's own files. */
  source: "upload" | "site" | "";
  use: "used" | "unused" | "";
  /** A design visualization, or a photo or film of a real finished piece. */
  shows: "visualization" | "real" | "";
  page: number;
};

/** The longest search. */
export const searchLimit = 100;
export const wholeLibrary: MediaView = { q: "", kind: "", source: "", use: "", shows: "", page: 1 };

/** The filters, each with its choices in words, in the order the screen offers them. The words also name a filter in use. */
export const mediaFilters = [
  { key: "kind", label: "Pictures or videos", every: "Both", choices: [["image", "Pictures"], ["video", "Videos"]] },
  { key: "source", label: "Where it comes from", every: "Anywhere", choices: [["upload", "Uploaded"], ["site", "The site's own"]] },
  { key: "use", label: "Used or not", every: "Used or not", choices: [["used", "Used"], ["unused", "Not used"]] },
  { key: "shows", label: "What it shows", every: "Anything", choices: [["visualization", "Visualizations"], ["real", "Real pieces"]] },
] as const;
export type FilterKey = (typeof mediaFilters)[number]["key"];

/** What the address of a page holds, as Next.js hands it over. */
type Query = Record<string, string | string[] | undefined>;

/** Reads the view from the address. Anything unknown is ignored, so an old or mistyped link still opens the library. */
export function readMediaView(query: Query): MediaView {
  const one = (key: string) => [query[key] ?? ""].flat()[0] ?? "";
  const choice = (key: FilterKey) => mediaFilters.find((filter) => filter.key === key)?.choices.find(([value]) => value === one(key))?.[0] ?? "";
  const page = Number(one("page"));
  return {
    q: storableText(one("q")).slice(0, searchLimit),
    ...({ kind: choice("kind"), source: choice("source"), use: choice("use"), shows: choice("shows") } as Pick<MediaView, FilterKey>),
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

/** Writes the view as the part of the address after the question mark. What is not set is left out. */
export function writeMediaView(view: MediaView): string {
  const params = new URLSearchParams();
  if (view.q.trim()) params.set("q", view.q);
  for (const { key } of mediaFilters) if (view[key]) params.set(key, view[key]);
  if (view.page > 1) params.set("page", String(view.page));
  return params.toString();
}

/** The view as `listMedia` asks for it. */
export function filtersOf({ q, kind, source, use, shows, page }: MediaView): MediaFilters {
  return {
    ...(q.trim() ? { search: q } : {}),
    ...(kind ? { kind } : {}),
    ...(source ? { source } : {}),
    ...(use ? { use } : {}),
    ...(shows ? { visualization: shows === "visualization" } : {}),
    page,
  };
}

/** True when something narrows the list: a search or a filter. */
export const isNarrowed = (view: MediaView) => Boolean(view.q.trim()) || mediaFilters.some(({ key }) => view[key]);

/** Why an item that was just added is not in the list on the screen, in words. Nothing when it is there: the newest come first. */
export function whyNotShown(item: Pick<MediaItem, "kind" | "source" | "visualization" | "useCount" | "alt" | "caption">, view: MediaView): string | undefined {
  const { kind, source, use, shows } = view;
  const text = [item.alt, item.caption].flatMap((words) => [words?.en, words?.hi, words?.gu]).join(" ").toLowerCase();
  const hidden =
    (kind && item.kind !== kind) ||
    (source && item.source !== source) ||
    (use && item.useCount > 0 !== (use === "used")) ||
    (shows && item.visualization !== (shows === "visualization")) ||
    !view.q.toLowerCase().split(/\s+/).every((word) => text.includes(word));
  if (hidden) return "It is hidden by the filters in use.";
  return view.page > 1 ? "It is on page 1." : undefined;
}

/* -------------------------------------------------------------------------- */
/* The search box beside an address that follows a moment later.               */
/* -------------------------------------------------------------------------- */

/**
 * What the search box holds while the address catches up. `seen` is the search
 * the list on the screen answers, `asked` the ones sent since and not answered
 * yet.
 */
export type SearchBox = { typed: string; seen: string; asked: string[] };

/** Notes that a search was sent. Only spaces are no search. */
export function searchSent(box: SearchBox, typed: string): SearchBox {
  const q = typed.trim() ? typed : "";
  return q === (box.asked.at(-1) ?? box.seen) ? box : { ...box, asked: [...box.asked, q] };
}

/**
 * The box once the list answers the search `q`. An answer to what was typed
 * here leaves the words alone, for more may have been typed since. Any other
 * change came from outside, such as the Studio menu or the Back button, and
 * the box then shows it.
 */
export function searchAnswered(box: SearchBox, q: string): SearchBox {
  if (q === box.seen) return box;
  const at = box.asked.indexOf(q);
  return at < 0 ? { typed: q, seen: q, asked: [] } : { ...box, seen: q, asked: box.asked.slice(at + 1) };
}
