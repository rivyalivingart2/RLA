"use client";

import { SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { unstable_rethrow, usePathname, useRouter, useSearchParams } from "next/navigation";
import { startTransition, useEffect, useId, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { DataTable, type DataColumn, type DataSort } from "@/components/studio/data-table";
import { FillPicture } from "@/components/studio/fill-picture";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { Notice, StatusLabel } from "@/components/ui/notice";
import type { ProductStatus } from "@/db/schema";
import { setProductStatusAction } from "@/features/products/studio-actions";
import type { ActionState } from "@/features/staff/actions";

/**
 * One product as the list shows it. The page makes these on the server, so
 * the price and the date are worded once and read the same in the browser.
 */
export type ProductListRow = {
  /** The reference, such as DP001. */
  id: string;
  name: string;
  /** Searched, not shown. */
  material: string;
  categorySlug: string;
  categoryName: string;
  collectionSlug: string;
  collectionName: string;
  status: ProductStatus;
  /** True when edits are saved that visitors do not see yet. */
  hasDraft: boolean;
  /** Whole rupees, or null for "Price on request". */
  priceInr: number | null;
  /** The price in words: "₹4,500" or "Price on request". */
  price: string;
  featured: boolean;
  sortOrder: number;
  /** When it last changed: in words, and as a number to sort by. */
  changed: string;
  changedAt: number;
  /** The address of the main picture, when there is one. */
  picture?: string;
};

/** A collection with its categories, for the filters. */
export type ProductListCollection = { slug: string; name: string; categories: { slug: string; name: string }[] };

/** What the person asked to see. All of it is kept in the address. */
type View = {
  q: string;
  status: ProductStatus | "";
  /** The address parts (slugs) of the chosen collection and category. */
  collection: string;
  category: string;
  featured: "yes" | "no" | "";
  /** Only products with unpublished changes. */
  draft: boolean;
  sort: DataSort;
  page: number;
};

const searchLimit = 100;
const statuses: readonly ProductStatus[] = ["published", "draft", "hidden"];
const statusDisplay = {
  published: { label: "Published", tone: "success", order: 0 },
  draft: { label: "Draft", tone: "warning", order: 1 },
  hidden: { label: "Hidden", tone: "neutral", order: 2 },
} as const;
const noun = ["product", "products"] as const;
const rowId = (row: ProductListRow) => row.id;
const rowName = (row: ProductListRow) => `${row.id}, ${row.name}`;

/**
 * The columns of the list. Status comes straight after the name, so it shows
 * without scrolling on a narrower screen. Collection and Order in lists are
 * there to be switched on under Columns.
 */
const columns: DataColumn<ProductListRow>[] = [
  { id: "picture", label: "Picture", place: "media", cell: (row) => <Thumbnail src={row.picture} /> },
  { id: "reference", label: "Reference", sortValue: (row) => row.id, cell: (row) => row.id },
  { id: "name", label: "Name", place: "title", pinned: true, wrap: true, canHide: false, sortValue: (row) => row.name, cell: (row) => <NameLink row={row} /> },
  { id: "status", label: "Status", place: "aside", sortValue: (row) => statusDisplay[row.status].order, sortWords: ["Published first", "Hidden first"], cell: (row) => <Status row={row} /> },
  { id: "category", label: "Category", sortValue: (row) => row.categoryName, cell: (row) => row.categoryName || <span className="text-muted">None</span> },
  { id: "collection", label: "Collection", hiddenAtFirst: true, sortValue: (row) => row.collectionName, cell: (row) => row.collectionName || <span className="text-muted">None</span> },
  {
    id: "price",
    label: "Price",
    align: "end",
    sortValue: (row) => row.priceInr || null,
    sortWords: ["Lowest first", "Highest first"],
    cell: (row) => <span className={row.priceInr ? undefined : "text-muted"}>{row.price}</span>,
  },
  {
    id: "featured",
    label: "Featured",
    sortValue: (row) => (row.featured ? 0 : 1),
    sortWords: ["Featured first", "Featured last"],
    cell: (row) => (row.featured ? "Yes" : <span className="text-muted">No</span>),
  },
  { id: "order", label: "Order in lists", align: "end", hiddenAtFirst: true, sortValue: (row) => row.sortOrder, sortWords: ["First to last", "Last to first"], cell: (row) => row.sortOrder },
  { id: "changed", label: "Last changed", largestFirst: true, sortValue: (row) => row.changedAt, sortWords: ["Oldest first", "Newest first"], cell: (row) => row.changed },
];

/** Reads the view from the address. Anything unknown is ignored, so an old or mistyped link still opens the list. */
function readView(params: URLSearchParams, collections: ProductListCollection[]): View {
  const one = (key: string) => params.get(key) ?? "";
  const collection = collections.find((item) => item.slug === one("collection"));
  // A category counts only inside the chosen collection.
  const category = (collection ? [collection] : collections).flatMap((item) => item.categories).find((item) => item.slug === one("category"));
  const featured = one("featured");
  const sortBy = columns.find((column) => column.sortValue && column.id === one("sort"));
  const page = Number(one("page"));
  return {
    q: one("q").slice(0, searchLimit),
    status: statuses.find((value) => value === one("status")) ?? "",
    collection: collection?.slug ?? "",
    category: category?.slug ?? "",
    featured: featured === "yes" || featured === "no" ? featured : "",
    draft: one("draft") === "yes",
    sort: sortBy ? { column: sortBy.id, descending: one("dir") === "desc" } : null,
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** Writes the view as the part of the address after the question mark. What is not set is left out. */
function writeView(view: View): string {
  const params = new URLSearchParams();
  if (view.q) params.set("q", view.q);
  if (view.status) params.set("status", view.status);
  if (view.collection) params.set("collection", view.collection);
  if (view.category) params.set("category", view.category);
  if (view.featured) params.set("featured", view.featured);
  if (view.draft) params.set("draft", "yes");
  if (view.sort) {
    params.set("sort", view.sort.column);
    if (view.sort.descending) params.set("dir", "desc");
  }
  if (view.page > 1) params.set("page", String(view.page));
  return params.toString();
}

/** Lower case, without accents or punctuation, so "live edge" finds "Live-edge" (as the shop's own search does). */
function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** The question asked before hiding: how many of the ticked products are on the website now, and so will leave it. */
function hideQuestion(live: number, ticked: number): string {
  const leaving = live === 1 ? "It leaves the website until you show it again." : "They leave the website until you show them again.";
  if (live === ticked) return live === 1 ? `Hide this product? ${leaving}` : `Hide ${live} products? ${leaving}`;
  return `${live} of the ${ticked} ticked products ${live === 1 ? "is" : "are"} on the website now. Hide ${live === 1 ? "it" : "them"}? ${leaving}`;
}

type ProductsTableProps = {
  rows: ProductListRow[];
  collections: ProductListCollection[];
  /** The owner: gets tick boxes, Hide and Show again. */
  canPublish: boolean;
};

/**
 * The product list of Studio: a search box, filters, and the table with its
 * sorting, columns and pages. Every product is already here, so each choice
 * shows at once; the choices are kept in the address, so a reload or the Back
 * button brings the same list back.
 */
export function ProductsTable({ rows, collections, canPublish }: ProductsTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const address = useSearchParams().toString();
  // A choice shows straight away from here; the address follows a moment later and is then the one source again.
  const [query, setQuery] = useOptimistic(address);
  const view = useMemo(() => readView(new URLSearchParams(query), collections), [query, collections]);

  const [answer, setAnswer] = useState<ActionState>({});
  const answerBox = useRef<HTMLDivElement>(null);
  const [busy, startAction] = useTransition();
  // Which of the two bulk buttons was pressed, so only that one shows it is working.
  const [doing, setDoing] = useState<"published" | "hidden" | null>(null);
  // The filters that are tucked away start open when one of them is in use.
  const [moreOpen, setMoreOpen] = useState(() => Boolean(view.category || view.featured || view.draft));
  const moreId = useId();

  // After an action the pressed button is gone, or was switched off for a moment. If that left the keyboard nowhere, it carries on from the answer.
  useEffect(() => {
    if ((answer.error || answer.done) && document.activeElement === document.body) answerBox.current?.focus({ preventScroll: true });
  }, [answer]);

  /** Shows a view and writes it into the address. */
  function show(next: View) {
    const text = writeView(next);
    if (text === writeView(view)) return;
    // The answer to an earlier action is about the list as it was.
    if (answer.error || answer.done) setAnswer({});
    startTransition(() => {
      setQuery(text);
      router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
    });
  }
  /** A new search, filter or sort order starts again at page 1. */
  const change = (part: Partial<View>) => show({ ...view, ...part, page: 1 });
  const clearFilters = () => change({ q: "", status: "", collection: "", category: "", featured: "", draft: false });

  const { q, status, collection, category, featured, draft } = view;
  const found = useMemo(() => {
    const words = plain(q).split(" ").filter(Boolean);
    return rows.filter((row) => {
      if (status && row.status !== status) return false;
      if (collection && row.collectionSlug !== collection) return false;
      if (category && row.categorySlug !== category) return false;
      if (featured && row.featured !== (featured === "yes")) return false;
      if (draft && !row.hasDraft) return false;
      if (words.length === 0) return true;
      // Every word typed must be somewhere in the name, the reference or the material.
      const text = plain(`${row.name} ${row.id} ${row.material}`);
      return words.every((word) => text.includes(word));
    });
  }, [rows, q, status, collection, category, featured, draft]);

  const chosenCollection = collections.find((item) => item.slug === collection);
  // For the Category filter: a collection without categories gives no empty group.
  const groups = collections.filter((item) => item.categories.length > 0);
  const chosenCategory = collections.flatMap((item) => item.categories).find((item) => item.slug === category);

  // The filters in use, each as a label that takes it away again.
  const inUse: { key: string; text: string; without: Partial<View> }[] = [];
  if (q.trim()) inUse.push({ key: "q", text: `Search: ${q.trim()}`, without: { q: "" } });
  if (status) inUse.push({ key: "status", text: `Status: ${statusDisplay[status].label}`, without: { status: "" } });
  if (chosenCollection) inUse.push({ key: "collection", text: `Collection: ${chosenCollection.name}`, without: { collection: "" } });
  if (chosenCategory) inUse.push({ key: "category", text: `Category: ${chosenCategory.name}`, without: { category: "" } });
  if (featured) inUse.push({ key: "featured", text: featured === "yes" ? "Featured" : "Not featured", without: { featured: "" } });
  if (draft) inUse.push({ key: "draft", text: "Has unpublished changes", without: { draft: false } });
  const moreInUse = inUse.filter((item) => item.key === "category" || item.key === "featured" || item.key === "draft").length;
  const filtersInUse = inUse.filter((item) => item.key !== "q").length;

  /** Hides the ticked products, or shows them again, and keeps the server's answer to show. */
  function setStatus(next: "published" | "hidden", ids: string[], clear: () => void) {
    if (next === "hidden") {
      const live = rows.filter((row) => row.status === "published" && ids.includes(row.id)).length;
      if (live > 0 && !window.confirm(hideQuestion(live, ids.length))) return;
    }
    const data = new FormData();
    data.set("status", next);
    for (const id of ids) data.append("ids", id);
    setDoing(next);
    startAction(async () => {
      let result: ActionState;
      try {
        result = await setProductStatusAction(data);
      } catch (error) {
        // A session that has ended sends the browser to the login page. That is Next's to carry out, not a failure to report.
        unstable_rethrow(error);
        result = { error: "That could not be done. Check your connection and try again." };
      }
      setAnswer(result);
      if (result.done) clear();
    });
  }

  const statusField = (
    <Field label="Status">
      <Select value={status} onChange={(event) => change({ status: statuses.find((value) => value === event.target.value) ?? "" })}>
        <option value="">Every status</option>
        {statuses.map((value) => (
          <option key={value} value={value}>
            {statusDisplay[value].label}
          </option>
        ))}
      </Select>
    </Field>
  );
  const collectionField = (
    <Field label="Collection">
      <Select
        value={collection}
        onChange={(event) => {
          const next = collections.find((item) => item.slug === event.target.value);
          // The chosen category stays only when it belongs to the new collection.
          change({ collection: next?.slug ?? "", category: !next || next.categories.some((item) => item.slug === category) ? category : "" });
        }}
      >
        <option value="">Every collection</option>
        {collections.map((item) => (
          <option key={item.slug} value={item.slug}>
            {item.name}
          </option>
        ))}
      </Select>
    </Field>
  );
  const categoryField = (
    <Field label="Category">
      <Select value={category} onChange={(event) => change({ category: event.target.value })}>
        <option value="">Every category</option>
        {chosenCollection
          ? chosenCollection.categories.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.name}
              </option>
            ))
          : groups.map((group) => (
              <optgroup key={group.slug} label={group.name}>
                {group.categories.map((item) => (
                  <option key={item.slug} value={item.slug}>
                    {item.name}
                  </option>
                ))}
              </optgroup>
            ))}
      </Select>
    </Field>
  );
  const featuredField = (
    <Field label="Featured">
      <Select value={featured} onChange={(event) => change({ featured: event.target.value === "yes" || event.target.value === "no" ? event.target.value : "" })}>
        <option value="">Featured or not</option>
        <option value="yes">Featured</option>
        <option value="no">Not featured</option>
      </Select>
    </Field>
  );
  const draftField = (
    <Checkbox checked={draft} onChange={(event) => change({ draft: event.target.checked })}>
      Has unpublished changes
    </Checkbox>
  );

  const toolbar = (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end xl:grid-cols-[minmax(0,1fr)_11rem_14rem_auto]">
        <Field label="Search by name, reference or material" className="md:col-span-3 xl:col-span-1">
          <Input type="search" value={q} onChange={(event) => change({ q: event.target.value })} maxLength={searchLimit} autoComplete="off" spellCheck={false} enterKeyHint="search" />
        </Field>
        <div className="hidden md:block">{statusField}</div>
        <div className="hidden md:block">{collectionField}</div>
        {/* From 768 px the less used filters open in a row underneath. */}
        <Button variant="outline" className="hidden md:inline-flex" aria-expanded={moreOpen} aria-controls={moreId} onClick={() => setMoreOpen(!moreOpen)}>
          <SlidersHorizontal aria-hidden="true" />
          {moreInUse > 0 ? `More filters (${moreInUse})` : "More filters"}
        </Button>
        {/* On a phone every filter is behind one button, in a sheet that rises from the bottom. */}
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" className="md:hidden">
              <SlidersHorizontal aria-hidden="true" />
              {filtersInUse > 0 ? `Filters (${filtersInUse})` : "Filters"}
            </Button>
          </DialogTrigger>
          <DialogContent title="Filters" closeLabel="Close the filters">
            <div className="flex flex-col gap-4 pb-1">
              {statusField}
              {collectionField}
              {categoryField}
              {featuredField}
              {draftField}
              <div className="flex flex-wrap gap-3">
                <DialogClose asChild>
                  <Button>{found.length === 1 ? "Show 1 product" : `Show ${found.length} products`}</Button>
                </DialogClose>
                {filtersInUse > 0 ? (
                  <Button variant="ghost" onClick={() => change({ status: "", collection: "", category: "", featured: "", draft: false })}>
                    Clear filters
                  </Button>
                ) : null}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div id={moreId} className={moreOpen ? "hidden gap-3 md:grid md:grid-cols-[minmax(0,16rem)_minmax(0,12rem)_auto] md:items-end" : "hidden"}>
        {categoryField}
        {featuredField}
        {draftField}
      </div>

      {inUse.length > 0 ? (
        <ul aria-label="Filters in use" className="flex flex-wrap items-center gap-2">
          {inUse.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                aria-label={`Remove the filter ${item.text}`}
                onClick={() => change(item.without)}
                className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-(--radius-button) border border-line px-3 text-left text-(length:--text-small) transition-colors duration-(--duration-micro) hover:border-gold hover:text-accent-strong"
              >
                <span className="min-w-0 wrap-anywhere">{item.text}</span>
                <X aria-hidden="true" className="size-4 shrink-0" />
              </button>
            </li>
          ))}
          <li>
            <Button variant="ghost" size="sm" className="min-h-11" onClick={clearFilters}>
              Clear filters
            </Button>
          </li>
        </ul>
      ) : null}
    </div>
  );

  return (
    <div className="mt-6 flex flex-col gap-4">
      <DataTable
        label="Products"
        columns={columns}
        rows={found}
        rowId={rowId}
        rowName={rowName}
        noun={noun}
        outOf={rows.length}
        selectable={canPublish}
        bulkActions={
          canPublish
            ? ({ ids, clear }) => (
                <>
                  <Button variant="outline" size="sm" className="min-h-11" loading={busy && doing === "hidden"} disabled={busy} onClick={() => setStatus("hidden", ids, clear)}>
                    Hide products
                  </Button>
                  <Button variant="outline" size="sm" className="min-h-11" loading={busy && doing === "published"} disabled={busy} onClick={() => setStatus("published", ids, clear)}>
                    Show products again
                  </Button>
                </>
              )
            : undefined
        }
        toolbar={rows.length > 0 ? toolbar : undefined}
        notice={
          answer.error || answer.done ? (
            <div ref={answerBox} tabIndex={-1} className="flex items-start gap-2">
              <Notice tone={answer.error ? "error" : "success"} title={answer.error ?? answer.done ?? ""} className="min-w-0 flex-1" />
              <Button variant="ghost" size="icon" aria-label="Close this message" onClick={() => setAnswer({})}>
                <X aria-hidden="true" />
              </Button>
            </div>
          ) : null
        }
        empty={
          rows.length === 0 ? (
            <p className="text-muted">There are no products yet. Start the first one with New product.</p>
          ) : (
            <p className="text-muted">No product matches. Try fewer words, or take a filter away.</p>
          )
        }
        sort={view.sort}
        onSortChange={(sort) => change({ sort })}
        page={view.page}
        onPageChange={(page) => show({ ...view, page })}
        columnsKey="studio.products.columns"
        usualOrder="Website order"
      />
      {found.some((row) => row.picture) ? <p className="type-caption">Product pictures are design visualizations.</p> : null}
    </div>
  );
}

/** The product's main picture, small. It is decoration here: the name beside it says which product it is. */
function Thumbnail({ src }: { src?: string }) {
  return <span className="relative block aspect-[4/5] w-10 overflow-hidden rounded-(--radius-image) border border-line bg-surface">{src ? <FillPicture src={src} sizes="40px" /> : null}</span>;
}

/** The product's name, which opens its editor. It is the one link of a row. */
function NameLink({ row }: { row: ProductListRow }) {
  return (
    <Link href={`/studio/products/${row.id}`} className="inline-flex min-h-11 items-center font-medium text-foreground transition-colors duration-(--duration-micro) hover:text-accent-strong">
      <span className="link-underline">{row.name || "No name yet"}</span>
    </Link>
  );
}

/** Published, Draft or Hidden, with a quiet note when edits are saved that visitors do not see yet. */
function Status({ row }: { row: ProductListRow }) {
  const { label, tone } = statusDisplay[row.status];
  return (
    <span className="flex flex-col items-start gap-0.5">
      <StatusLabel tone={tone}>{label}</StatusLabel>
      {row.hasDraft ? <span className="text-(length:--text-small) text-muted">Unpublished changes</span> : null}
    </span>
  );
}
