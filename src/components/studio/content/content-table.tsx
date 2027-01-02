"use client";

import { SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { startTransition, useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { focusIsLost, useQuestion } from "@/components/studio/confirm-dialog";
import { DataTable, type DataColumn } from "@/components/studio/data-table";
import { Thumb } from "@/components/studio/editor/thumb";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import { statusDisplay, unpublishedChanges } from "@/components/studio/status";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { Notice, StatusLabel } from "@/components/ui/notice";
import type { ContentStatus } from "@/db/schema";
import type { StatusKind } from "@/features/content/records";
import { setRecordStatusAction, type RecordStatusState } from "@/features/content/studio-actions";
import { listStatuses, searchLimit } from "@/features/products/list-view";
import { cn } from "@/lib/utils";
import { bulkQuestion, editorHref, nouns } from "./content-doc";
import { readContentView, rowsInContentView, topicsOf, writeContentView, type ContentRow, type ContentView } from "./content-view";

/** What is different about each list. `search` names the search box: the few pages need none. Creations and testimonials have no topics, and words of their own where there is none yet (consent-screen.tsx). */
const lists = {
  page: { label: "Pages", usualOrder: "Usual order", empty: "There are no pages yet. They come with the website.", search: null, everyTopic: "Every kind" },
  post: { label: "Articles", usualOrder: "Website order", empty: "There are no articles yet. Start the first one with New article.", search: "Search by title, topic or address", everyTopic: "Every topic" },
  faq: { label: "Questions", usualOrder: "Website order", empty: "There are no questions yet. Start the first one with New question.", search: "Search by title, topic or address", everyTopic: "Every topic" },
  creation: { label: "Creations", usualOrder: "Website order", empty: "There are no creations yet.", search: "Search by title or address", everyTopic: null },
  testimonial: { label: "Testimonials", usualOrder: "Website order", empty: "There are no testimonials yet.", search: "Search by name or by words of the quote", everyTopic: null },
} as const satisfies Record<StatusKind, unknown>;

const rowId = (row: ContentRow) => row.slug;
/** What a row is called. Only a testimonial has a quote, and its title is a name. */
const rowName = (row: ContentRow) => row.title || (row.quote === undefined ? "Without a title" : "Without a name");
const nothingChosen = { q: "", status: "", topic: "", draft: false } as const;

type Column = DataColumn<ContentRow>;
const byDate = ["Oldest first", "Newest first"] as const;
const quiet = (text: string) => <span className="text-muted">{text}</span>;

const titleColumn = (kind: StatusKind, label: string): Column => ({ id: "title", label, place: "title", pinned: true, wrap: true, canHide: false, sortValue: (row) => row.title, cell: (row) => <TitleLink kind={kind} row={row} /> });
const topicColumn = (label: string, wrap = false): Column => ({ id: "topic", label, wrap, sortValue: (row) => row.topics[0], cell: (row) => row.topics.join(", ") || quiet("None yet") });
const statusColumn: Column = { id: "status", label: "Status", place: "aside", sortValue: (row) => listStatuses.indexOf(row.status), sortWords: ["Published first", "Hidden first"], cell: (row) => <Status row={row} /> };
const addressColumn: Column = { id: "address", label: "Address", hiddenAtFirst: true, sortValue: (row) => row.path, cell: (row) => <Address row={row} /> };
const publishedColumn: Column = { id: "published", label: "First published", largestFirst: true, hiddenAtFirst: true, sortValue: (row) => row.publishedAt, sortWords: byDate, cell: (row) => row.published || quiet("Not yet") };
const changedColumn: Column = { id: "changed", label: "Last changed", largestFirst: true, sortValue: (row) => row.changedAt, sortWords: byDate, cell: (row) => row.changed };

/** The columns of each list. The address and the first day of publishing can be switched on under Columns where they are not shown. */
const columns: Record<StatusKind, Column[]> = {
  page: [titleColumn("page", "Page"), statusColumn, topicColumn("Kind"), { ...addressColumn, hiddenAtFirst: false }, publishedColumn, changedColumn],
  post: [titleColumn("post", "Title"), statusColumn, topicColumn("Topics", true), addressColumn, publishedColumn, changedColumn],
  faq: [titleColumn("faq", "Question"), statusColumn, topicColumn("Topic"), addressColumn, publishedColumn, changedColumn],
  creation: [
    { id: "picture", label: "Picture", place: "media", cell: (row) => <Cover row={row} /> },
    titleColumn("creation", "Title"),
    statusColumn,
    { id: "finished", label: "Finished", largestFirst: true, sortValue: (row) => row.finishedOn, sortWords: byDate, cell: (row) => row.finished || quiet("No date") },
    { id: "featured", label: "Featured", sortValue: (row) => (row.featured ? 0 : 1), sortWords: ["Featured first", "Featured last"], cell: (row) => (row.featured ? "Yes" : quiet("No")) },
    addressColumn,
    publishedColumn,
    changedColumn,
  ],
  testimonial: [
    titleColumn("testimonial", "Name"),
    { id: "quote", label: "Quote", wrap: true, cell: (row) => <span className="line-clamp-2 max-w-(--container-form)">{row.quote || quiet("Not written yet")}</span> },
    statusColumn,
    { id: "stars", label: "Stars", hiddenAtFirst: true, sortValue: (row) => row.stars, sortWords: ["Fewest first", "Most first"], cell: (row) => row.stars ?? quiet("None given") },
    publishedColumn,
    changedColumn,
  ],
};
/** The columns each list can be sorted by. */
const sortable = Object.fromEntries(Object.entries(columns).map(([kind, list]) => [kind, list.flatMap((column) => (column.sortValue ? [column.id] : []))])) as Record<StatusKind, string[]>;

type ContentTableProps = {
  kind: StatusKind;
  /** Keep this list the same while nothing changed: give the one the server sent. */
  rows: ContentRow[];
  /** The owner: gets tick boxes, and the buttons that publish, hide and return to draft. */
  canPublish: boolean;
};

/**
 * The list of one kind, such as the articles or the creations: a search box,
 * filters, and the table. Every row is already here, so each choice shows at once. The
 * choices are kept in the address, so a reload or the Back button brings the
 * same list back.
 */
export function ContentTable({ kind, rows, canPublish }: ContentTableProps) {
  const words = lists[kind];
  const [one, many] = nouns[kind];
  const pathname = usePathname();
  const address = useSearchParams().toString();
  // A choice shows straight away from here; the address follows a moment later and is then the one source again.
  const [query, setQuery] = useOptimistic(address);
  const topics = useMemo(() => topicsOf(rows), [rows]);
  const view = useMemo(() => {
    const asked = readContentView(new URLSearchParams(query), topics, sortable[kind]);
    // Where the list has no filters, none may be in use unseen.
    return lists[kind].search ? asked : { ...asked, ...nothingChosen };
  }, [query, topics, kind]);

  const [answer, setAnswer] = useState<RecordStatusState>({});
  const answered = Boolean(answer.done || answer.error);
  const answerBox = useRef<HTMLDivElement>(null);
  const [ask, questionWindow] = useQuestion();
  const filters = useRef<HTMLDivElement>(null);
  const [busy, startAction] = useTransition();
  // Which of the buttons was pressed, so only that one shows it is working.
  const [doing, setDoing] = useState<ContentStatus | null>(null);

  // After an action the pressed button is gone. If that left the keyboard nowhere, it carries on from the answer.
  useEffect(() => {
    if (answered && focusIsLost()) answerBox.current?.focus({ preventScroll: true });
  }, [answer, answered]);

  /** Shows a view and writes it into the address, without asking the server for the page again. */
  function show(next: ContentView) {
    const text = writeContentView(next);
    if (text === writeContentView(view)) return;
    // The answer to an earlier action is about the list as it was.
    if (answered) setAnswer({});
    startTransition(() => {
      setQuery(text);
      window.history.replaceState(null, "", text ? `${pathname}?${text}` : pathname);
    });
  }
  /** A new search, filter or sort order starts again at page 1. */
  const change = (part: Partial<ContentView>) => show({ ...view, ...part, page: 1 });
  /** Takes filters away by a button that goes with them. Keyboard focus moves to the block of filters, not into the search box, which would bring up the keyboard of a phone. */
  const takeAway = (without: Partial<ContentView>) => {
    filters.current?.focus({ preventScroll: true });
    change(without);
  };

  const { q, status, topic, draft } = view;
  const found = useMemo(() => rowsInContentView(rows, { q, status, topic, draft }), [rows, q, status, topic, draft]);

  // The filters in use, each as a label that takes it away again.
  const inUse: { key: string; text: string; without: Partial<ContentView> }[] = [];
  if (q.trim()) inUse.push({ key: "q", text: `Search: ${q.trim()}`, without: { q: "" } });
  if (status) inUse.push({ key: "status", text: `Status: ${statusDisplay[status].label}`, without: { status: "" } });
  if (topic) inUse.push({ key: "topic", text: `Topic: ${topic}`, without: { topic: "" } });
  if (draft) inUse.push({ key: "draft", text: "Has unpublished changes", without: { draft: false } });
  const filtersInUse = inUse.filter((item) => item.key !== "q").length;

  /** Asks first when visitors will notice it, then changes the status and keeps the server's answer to show. */
  function setStatus(next: ContentStatus, ticked: ContentRow[], clear: () => void) {
    const go = () => {
      const form = new FormData();
      form.set("kind", kind);
      form.set("status", next);
      // With the version this list showed, so that nothing is published that was saved since and that nobody here has seen.
      for (const row of ticked) {
        form.append("id", row.id);
        form.append("version", String(row.version));
      }
      setDoing(next);
      startAction(async () => {
        let result: RecordStatusState;
        try {
          result = await setRecordStatusAction(form);
        } catch (error) {
          // The person's access has changed, and the browser is on its way to another page.
          if (sentElsewhere(error)) return;
          result = { error: "That could not be done. Check your connection and try again." };
        }
        setAnswer(result);
        if (result.done || result.refused) clear();
      });
    };
    const question = bulkQuestion(kind, next, ticked);
    if (question) ask(question, go);
    else go();
  }

  const statusField = (
    <Field label="Status">
      <Select value={status} onChange={(event) => change({ status: listStatuses.find((value) => value === event.target.value) ?? "" })}>
        <option value="">Every status</option>
        {listStatuses.map((value) => (
          <option key={value} value={value}>
            {statusDisplay[value].label}
          </option>
        ))}
      </Select>
    </Field>
  );
  const topicField = words.everyTopic ? (
    <Field label="Topic">
      <Select value={topic} onChange={(event) => change({ topic: event.target.value })}>
        <option value="">{words.everyTopic}</option>
        {topics.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </Select>
    </Field>
  ) : null;
  const draftField = (
    <Checkbox checked={draft} onChange={(event) => change({ draft: event.target.checked })}>
      Has unpublished changes
    </Checkbox>
  );

  // The few pages are all in view at once, so they need no search and no filters.
  const toolbar = words.search ? (
    <div ref={filters} role="group" aria-label="Search and filters" tabIndex={-1} className="flex flex-col gap-3">
      <div className={cn("grid gap-3 md:items-end", topicField ? "md:grid-cols-[minmax(0,12rem)_minmax(0,16rem)_auto] xl:grid-cols-[minmax(0,1fr)_11rem_16rem_auto]" : "md:grid-cols-[minmax(0,12rem)_auto_1fr] xl:grid-cols-[minmax(0,1fr)_11rem_auto]")}>
        <Field label={words.search} className="md:col-span-3 xl:col-span-1">
          <Input type="search" value={q} onChange={(event) => change({ q: event.target.value })} maxLength={searchLimit} autoComplete="off" spellCheck={false} enterKeyHint="search" />
        </Field>
        <div className="hidden md:block">{statusField}</div>
        {topicField ? <div className="hidden md:block">{topicField}</div> : null}
        <div className="hidden md:block">{draftField}</div>
        {/* On a phone the filters are behind one button, in a sheet that rises from the bottom. */}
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
              {topicField}
              {draftField}
              <div className="flex flex-wrap gap-3 *:grow">
                <DialogClose asChild>
                  <Button>{found.length === 1 ? `Show 1 ${one}` : `Show ${found.length} ${many}`}</Button>
                </DialogClose>
                {filtersInUse > 0 ? (
                  <Button variant="ghost" onClick={() => change({ ...nothingChosen, q })}>
                    Clear filters
                  </Button>
                ) : null}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {inUse.length > 0 ? (
        <ul aria-label="Filters in use" className="flex flex-wrap items-center gap-2">
          {inUse.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                aria-label={`Remove the filter ${item.text}`}
                onClick={() => takeAway(item.without)}
                className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-(--radius-button) border border-line px-3 text-left text-(length:--text-small) transition-colors duration-(--duration-micro) hover:border-gold hover:text-accent-strong"
              >
                <span className="min-w-0 wrap-anywhere">{item.text}</span>
                <X aria-hidden="true" className="size-4 shrink-0" />
              </button>
            </li>
          ))}
          <li>
            <Button variant="ghost" size="sm" className="min-h-11" onClick={() => takeAway(nothingChosen)}>
              Clear filters
            </Button>
          </li>
        </ul>
      ) : null}
    </div>
  ) : undefined;

  return (
    <div className="mt-6 flex flex-col gap-4">
      <DataTable
        label={words.label}
        columns={columns[kind]}
        rows={found}
        rowId={rowId}
        rowName={rowName}
        noun={nouns[kind]}
        outOf={rows.length}
        selectable={canPublish}
        bulkActions={
          canPublish
            ? ({ ids, clear }) => (
                // Another search or filter leaves other rows, so "the others as well" has to be ticked again.
                <BulkButtons key={`${q} ${status} ${topic} ${draft}`} many={many} found={found} ids={ids} busy={busy} doing={doing} onPress={(next, ticked) => setStatus(next, ticked, clear)} />
              )
            : undefined
        }
        toolbar={rows.length > 0 ? toolbar : undefined}
        notice={
          answered ? (
            <div ref={answerBox} tabIndex={-1} className="flex flex-col gap-2">
              <Answer kind={kind} answer={answer} rows={rows} />
            </div>
          ) : null
        }
        onCloseNotice={() => setAnswer({})}
        empty={<p className="text-muted">{rows.length === 0 ? words.empty : `No ${one} matches. Try fewer words, or take a filter away.`}</p>}
        sort={view.sort}
        onSortChange={(sort) => change({ sort })}
        page={view.page}
        onPageChange={(page) => show({ ...view, page })}
        columnsKey={`studio.content.${kind}.columns`}
        usualOrder={words.usualOrder}
      />
      {questionWindow}
    </div>
  );
}

type BulkButtonsProps = {
  many: string;
  /** The rows of the list as the filters leave it, on every page. */
  found: ContentRow[];
  /** The ticked ones. */
  ids: string[];
  busy: boolean;
  doing: ContentStatus | null;
  onPress: (status: ContentStatus, rows: ContentRow[]) => void;
};

/** What can be done with the ticked rows. One more tick takes in the rest of the list, also on its other pages. */
function BulkButtons({ many, found, ids, busy, doing, onPress }: BulkButtonsProps) {
  const [others, setOthers] = useState(false);
  const left = found.length - ids.length;
  const everything = others && left > 0;
  const press = (status: ContentStatus) => onPress(status, everything ? found : found.filter((row) => ids.includes(row.slug)));
  const button = (status: ContentStatus, text: string) => (
    <Button variant="outline" size="sm" className="min-h-11" loading={busy && doing === status} disabled={busy} onClick={() => press(status)}>
      {text}
    </Button>
  );
  return (
    <>
      {left > 0 ? (
        <Checkbox checked={everything} disabled={busy} onChange={(event) => setOthers(event.target.checked)}>
          {left === 1 ? "The other one in this list as well" : `The other ${left} ${many} in this list as well`}
        </Checkbox>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {button("published", "Publish")}
        {button("hidden", "Hide")}
        {button("draft", "Return to draft")}
      </div>
    </>
  );
}

/** What came of a change of status: what was done, and every record that could not be published with the reasons. */
function Answer({ kind, answer: { done, error, refused }, rows }: { kind: StatusKind; answer: RecordStatusState; rows: ContentRow[] }) {
  const [one, many] = nouns[kind];
  return (
    <>
      {done ? <Notice tone="success" title={done} /> : null}
      {refused && refused.length > 0 ? (
        <Notice tone="error" title={refused.length === 1 ? `1 ${one} could not be published` : `${refused.length} ${many} could not be published`}>
          <ul className="max-h-48 overflow-y-auto">
            {refused.map(({ id, title, problems }) => {
              const row = rows.find((candidate) => candidate.id === id);
              const name = title || (row ? rowName(row) : "Without a title");
              return (
                <li key={id} className="py-1 wrap-anywhere">
                  {row ? (
                    <Link href={editorHref(kind, row)} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4 hover:text-accent-strong">
                      {name}
                    </Link>
                  ) : (
                    <strong className="font-semibold">{name}</strong>
                  )}
                  <span className="block">{problems.join(" ")}</span>
                </li>
              );
            })}
          </ul>
        </Notice>
      ) : error ? (
        <Notice tone="error" title={error} />
      ) : null}
    </>
  );
}

/** The title, which opens the editor, and the name of a page in the menu where that is another one. */
function TitleLink({ kind, row }: { kind: StatusKind; row: ContentRow }) {
  const { menuName } = row;
  return (
    <>
      <Link href={editorHref(kind, row)} className="inline-flex min-h-11 min-w-11 items-center font-medium text-foreground wrap-anywhere max-md:py-1.5 transition-colors duration-(--duration-micro) hover:text-accent-strong">
        <span className="link-underline">{rowName(row)}</span>
      </Link>
      {menuName && menuName !== row.title ? <span className="-mt-1 block pb-1 text-(length:--text-small) font-normal text-muted">{menuName} in the menu</span> : null}
    </>
  );
}

/** The first picture of a creation, or an empty frame. Its description is not needed here: the title stands beside it. */
function Cover({ row: { cover } }: { row: ContentRow }) {
  if (!cover) return <span className="block size-14 rounded-(--radius-image) border border-line bg-surface" />;
  return <Thumb picture={cover.picture} film={cover.film} sizes="56px" className="size-14" />;
}

/** Published, Draft or Hidden, with a quiet note when edits are saved that visitors do not see yet, and one when it stands on the home page. */
function Status({ row }: { row: ContentRow }) {
  const { label, tone } = statusDisplay[row.status];
  return (
    <span className="flex flex-col items-start gap-0.5">
      <StatusLabel tone={tone}>{label}</StatusLabel>
      {row.hasDraft ? <span className="text-(length:--text-small) text-muted">{unpublishedChanges.label}</span> : null}
      {row.onHome ? <span className="text-(length:--text-small) text-accent-strong">On the home page</span> : null}
    </span>
  );
}

/** Where it is on the website: a link while visitors can open it. It is tall enough for a finger without making the line taller. */
function Address({ row }: { row: ContentRow }) {
  if (row.status !== "published") return <span className="text-muted wrap-anywhere">{row.path}</span>;
  return (
    <a href={`/en${row.path}`} target="_blank" rel="noopener" className="-my-3 inline-flex min-h-11 min-w-11 items-center wrap-anywhere transition-colors duration-(--duration-micro) hover:text-accent-strong">
      <span className="link-underline">{row.path}</span>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
