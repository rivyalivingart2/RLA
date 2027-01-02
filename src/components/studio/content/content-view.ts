/*
 * What a content list of Studio (pages, the journal, the questions, the
 * creations, the testimonials) shows: the search, the filters, the order and
 * the page a person chose, as they are written in the address, and the rows
 * they leave. Plain code, so the browser runs it and it is tested.
 */
import type { DataSort } from "@/components/studio/data-table";
import type { EditorPicture } from "@/components/studio/editor/thumb";
import type { ContentStatus } from "@/db/schema";
import { listStatuses, searchLimit } from "@/features/products/list-view";
import { plainWords } from "@/features/products/summary";

/** One record as its list shows it. The server makes these, so a date is worded once and reads the same in the browser. */
export type ContentRow = {
  id: string;
  slug: string;
  /** In English. The customer's name for a testimonial. */
  title: string;
  /** What the website's menu calls a page, when its title says something else. */
  menuName?: string;
  /** The topics, or the kind of a page. Creations and testimonials have none. */
  topics: string[];
  status: ContentStatus;
  /** The server's count of saves when the list was read. */
  version: number;
  /** True when edits are saved that visitors do not see yet. */
  hasDraft: boolean;
  /** When it last changed, and when it was first published: in words, and as a number to sort by. */
  changed: string;
  changedAt: number;
  published: string;
  publishedAt: number | null;
  /** Its place on the website without the language: /journal/a-name. */
  path: string;
  /** Of a creation: its first picture, the day it was finished (in words, and as it is stored), and whether it comes first on the home page. */
  cover?: { picture: EditorPicture; film: boolean };
  finished?: string;
  finishedOn?: string;
  featured?: boolean;
  /** Of a creation or a testimonial: true for one that stands on the home page now. */
  onHome?: boolean;
  /** Of a testimonial: the whole quote in English, and the stars the customer gave. */
  quote?: string;
  stars?: number;
};

/** What the person asked to see. All of it is kept in the address. */
export type ContentView = {
  q: string;
  status: ContentStatus | "";
  topic: string;
  /** Only what has unpublished changes. */
  draft: boolean;
  sort: DataSort;
  page: number;
};

/** The topics in use, in alphabetical order, to choose from. */
export const topicsOf = (rows: Pick<ContentRow, "topics">[]): string[] => [...new Set(rows.flatMap((row) => row.topics))].sort((a, b) => a.localeCompare(b));

/** Reads the view from the address. Anything unknown is ignored, so an old or mistyped link still opens the list. `sortable` names the columns the list can be sorted by. */
export function readContentView(params: URLSearchParams, topics: string[], sortable: string[]): ContentView {
  const one = (key: string) => params.get(key) ?? "";
  const page = Number(one("page"));
  return {
    q: one("q").slice(0, searchLimit),
    status: listStatuses.find((value) => value === one("status")) ?? "",
    topic: topics.includes(one("topic")) ? one("topic") : "",
    draft: one("draft") === "yes",
    sort: sortable.includes(one("sort")) ? { column: one("sort"), descending: one("dir") === "desc" } : null,
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** Writes the view as the part of the address after the question mark. What is not set is left out. */
export function writeContentView({ q, status, topic, draft, sort, page }: ContentView): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status) params.set("status", status);
  if (topic) params.set("topic", topic);
  if (draft) params.set("draft", "yes");
  if (sort) {
    params.set("sort", sort.column);
    if (sort.descending) params.set("dir", "desc");
  }
  if (page > 1) params.set("page", String(page));
  return params.toString();
}

/** The rows a view asks for, in the order they came. Every word typed must be somewhere in the title, the topics, the quote or the address. */
export function rowsInContentView<Row extends Pick<ContentRow, "id" | "slug" | "title" | "menuName" | "quote" | "topics" | "status" | "hasDraft">>(rows: Row[], { q, status, topic, draft }: Omit<ContentView, "sort" | "page">): Row[] {
  const words = plainWords(q).split(" ").filter(Boolean);
  return rows.filter((row) => {
    if (status && row.status !== status) return false;
    if (topic && !row.topics.includes(topic)) return false;
    if (draft && !row.hasDraft) return false;
    if (words.length === 0) return true;
    // A testimonial has no address, so its id stands there, which nobody searches for.
    const address = row.slug === row.id ? "" : row.slug;
    const text = plainWords([row.title, row.menuName ?? "", ...row.topics, row.quote ?? "", address].join(" "));
    return words.every((word) => text.includes(word));
  });
}
