"use client";

import {
  columnVisibilityFeature,
  createPaginatedRowModel,
  createSortedRowModel,
  functionalUpdate,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnDef,
  type ColumnVisibilityState,
  type PaginationState,
  type RowData,
  type RowSelectionState,
  type SortFn,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, Check, ChevronsUpDown, Columns3, Minus, X } from "lucide-react";
import { Popover } from "radix-ui";
import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ChangeEventHandler, type ReactNode } from "react";
import { StickyBar } from "@/components/studio/sticky-bar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/* What a screen gives the table.                                              */
/* -------------------------------------------------------------------------- */

/** One column of a Studio data table. */
export type DataColumn<Row> = {
  /** A short fixed name without spaces or colons. A screen may put it in the address, and the saved choice of columns uses it. */
  id: string;
  /** The heading of the column, and the label beside the value on a phone. */
  label: string;
  /** What a cell shows. */
  cell: (row: Row) => ReactNode;
  /** The value to sort by. Without it the column cannot be sorted. Rows that have no value come last either way. */
  sortValue?: (row: Row) => string | number | null | undefined;
  /** The names of the two directions, smallest first and then largest first. "A to Z" and "Z to A" when left out. */
  sortWords?: readonly [string, string];
  /** The first press sorts largest first, as suits a date. */
  largestFirst?: boolean;
  /** Numbers and prices sit against the right edge. */
  align?: "end";
  /** A name or other long text may run over several lines. Every other column stays on one line. */
  wrap?: boolean;
  /** Stays in view while a wide table is scrolled sideways. For one column: the one that names the row. */
  pinned?: boolean;
  /** False for a column that must always show. */
  canHide?: boolean;
  /** Hidden until the person ticks it under Columns. */
  hiddenAtFirst?: boolean;
  /**
   * Its place in the block that stands for a row on a phone: the block's
   * heading, straight under the heading without a label, or the picture.
   * A labelled line when left out.
   */
  place?: "title" | "aside" | "media";
};

/** The column the rows are sorted by. `null` is the order the rows were given in. */
export type DataSort = { column: string; descending: boolean } | null;

type DataTableProps<Row extends RowData> = {
  /** What the table lists, for screen readers: "Products". */
  label: string;
  /** Keep this list the same from one render to the next: write it outside the component, or wrap it in useMemo. */
  columns: DataColumn<Row>[];
  /** The rows to show, already searched and filtered. Give the same list again while nothing changed. */
  rows: Row[];
  rowId: (row: Row) => string;
  /** How a row is named to a screen reader, for its tick box: "DP001, Rose frame". */
  rowName: (row: Row) => string;
  /** What one row and several rows are called: ["product", "products"]. */
  noun: readonly [string, string];
  /** How many rows there are before any search or filter, to say "12 of 120 products". */
  outOf?: number;
  /** Gives every row a tick box. */
  selectable?: boolean;
  /** The buttons that act on the ticked rows. Drawn only while rows are ticked; call `clear` once the action is done. */
  bulkActions?: (ticked: { ids: string[]; clear: () => void }) => ReactNode;
  /** Above the table: the search box and the filters of the screen. */
  toolbar?: ReactNode;
  /** The answer to an action. It stays in view at the top of the list while it is shown. */
  notice?: ReactNode;
  /** Takes the notice away when the person closes it. With it, the notice has a close button. */
  onCloseNotice?: () => void;
  /** Shown in place of the table when there are no rows. */
  empty: ReactNode;
  /** Rows on a page. */
  pageSize?: number;
  /**
   * The sorting and the page number are the screen's to keep (in the address,
   * say) when it passes them. It then returns to page 1 itself whenever the
   * sorting, the search or a filter changes. Left out, the table keeps them.
   */
  sort?: DataSort;
  onSortChange?: (sort: DataSort) => void;
  page?: number;
  onPageChange?: (page: number) => void;
  /** The name under which the choice of columns is kept in this browser. Without it there is no Columns button. */
  columnsKey?: string;
  /** What the order the rows are given in is called, for the sorting list on a phone. "The usual order" when left out. */
  usualOrder?: string;
};

/* -------------------------------------------------------------------------- */
/* Fixed parts.                                                                */
/* -------------------------------------------------------------------------- */

/** The parts of TanStack Table this table uses. Sorting and pages are worked out in the browser. */
const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
  rowSelectionFeature,
  columnVisibilityFeature,
});
type Features = typeof features;

const defaultSortWords = ["A to Z", "Z to A"] as const;
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** Orders two values of a column: numbers by size, words the way a person would ("DP2" before "DP10", capitals ignored). */
function compare(a: unknown, b: unknown): number {
  return typeof a === "number" && typeof b === "number" ? a - b : collator.compare(String(a), String(b));
}

/** The ticks without those of rows that are no longer in the list. */
function keepPresent(ticked: RowSelectionState, present: Set<string>): RowSelectionState {
  const kept: RowSelectionState = {};
  let dropped = false;
  for (const id of Object.keys(ticked)) {
    if (present.has(id)) kept[id] = true;
    else dropped = true;
  }
  return dropped ? kept : ticked;
}

/*
 * The choice of columns is kept in this browser, so it is the same at the next
 * visit. Where the browser refuses to store anything, it lasts until the page
 * is closed.
 */
const choiceListeners = new Set<() => void>();
const choiceMemory = new Map<string, string>();

function subscribeToChoices(listener: () => void) {
  choiceListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    choiceListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function readChoice(key: string): string | null {
  try {
    return window.localStorage.getItem(key) ?? choiceMemory.get(key) ?? null;
  } catch {
    return choiceMemory.get(key) ?? null;
  }
}

/** Saves the choice, or forgets it when `choice` is null. */
function saveChoice(key: string, choice: ColumnVisibilityState | null) {
  try {
    if (choice) {
      choiceMemory.set(key, JSON.stringify(choice));
      window.localStorage.setItem(key, JSON.stringify(choice));
    } else {
      choiceMemory.delete(key);
      window.localStorage.removeItem(key);
    }
  } catch {
    // Storage is switched off in this browser: the choice is kept in memory only.
  }
  for (const listener of choiceListeners) listener();
}

/** Reads a saved choice. Anything that is not a yes or a no is ignored, so an old or damaged value cannot break the table. */
function parseChoice(text: string | null): ColumnVisibilityState {
  if (!text) return {};
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== "object" || value === null) return {};
    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"));
  } catch {
    return {};
  }
}

const headCell = "border-b border-line-strong px-3 text-left align-bottom font-semibold text-muted whitespace-nowrap";
const bodyCell = "border-b border-line px-3 py-2 align-middle transition-colors duration-(--duration-micro) group-hover/row:bg-surface group-focus-within/row:bg-surface group-data-[ticked]/row:bg-surface";
/** A cell that stays in view while the table scrolls sideways. It needs a solid background to cover what passes under it. */
const stuck = "sticky z-(--z-raised) bg-background";
/** The pinned column gets a line at its side while other columns are passing under it. */
const pinnedEdge = "border-r border-r-transparent group-data-[scrolled]/scroll:border-r-line-strong";

/* -------------------------------------------------------------------------- */
/* The table.                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * The data table of Studio, built on TanStack Table: column headings that
 * sort, tick boxes for acting on several rows at once, a choice of columns,
 * and pages. From 768 px it is a real table, which scrolls inside its own box
 * when it is wider than the screen; on a phone every row is a block with its
 * column labels. A tick lasts only while its row is in the list.
 */
export function DataTable<Row extends RowData>({
  label,
  columns,
  rows,
  rowId,
  rowName,
  noun,
  outOf,
  selectable = false,
  bulkActions,
  toolbar,
  notice,
  onCloseNotice,
  empty,
  pageSize = 25,
  sort: givenSort,
  onSortChange,
  page: givenPage,
  onPageChange,
  columnsKey,
  usualOrder = "The usual order",
}: DataTableProps<Row>) {
  const top = useRef<HTMLDivElement>(null);
  // The rows as a wide screen and as a phone shows them, or what stands there when there are none.
  const wideRows = useRef<HTMLDivElement>(null);
  const blocks = useRef<HTMLUListElement>(null);
  const nothing = useRef<HTMLDivElement>(null);

  // The sorting and the page number are the screen's when it passes them, and the table's own otherwise.
  const [ownSort, setOwnSort] = useState<DataSort>(null);
  const [ownPage, setOwnPage] = useState(1);
  const sort = givenSort === undefined ? ownSort : givenSort;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(Math.max(1, givenPage ?? ownPage), pageCount);

  // True while the table is scrolled sideways inside its box.
  const [scrolled, setScrolled] = useState(false);
  const [ticked, setTicked] = useState<RowSelectionState>({});
  const [seenRows, setSeenRows] = useState(rows);
  if (rows !== seenRows) {
    // The list changed: a row that a new search or filter leaves out loses its tick, and the table's own page starts again.
    const present = new Set(rows.map(rowId));
    setSeenRows(rows);
    setTicked((before) => keepPresent(before, present));
    setOwnPage(1);
  }

  const savedChoice = useSyncExternalStore(
    subscribeToChoices,
    () => (columnsKey ? readChoice(columnsKey) : null),
    () => null,
  );
  const usual = useMemo<ColumnVisibilityState>(() => Object.fromEntries(columns.map((column) => [column.id, !column.hiddenAtFirst])), [columns]);
  const visibility = useMemo<ColumnVisibilityState>(() => {
    const saved = parseChoice(savedChoice);
    return Object.fromEntries(columns.map((column) => [column.id, column.canHide === false ? true : (saved[column.id] ?? usual[column.id])]));
  }, [columns, savedChoice, usual]);

  const sortColumn = sort?.column;
  const sortDescending = sort?.descending ?? false;
  const sorting = useMemo<SortingState>(() => (sortColumn ? [{ id: sortColumn, desc: sortDescending }] : []), [sortColumn, sortDescending]);
  const pagination = useMemo<PaginationState>(() => ({ pageIndex: page - 1, pageSize }), [page, pageSize]);

  const byId = useMemo(() => new Map(columns.map((column) => [column.id, column])), [columns]);
  const definitions = useMemo<ColumnDef<Features, Row>[]>(() => {
    const byValue: SortFn<Features, Row> = (a, b, id) => compare(a.getValue(id), b.getValue(id));
    return columns.map((column) => ({
      id: column.id,
      header: column.label,
      accessorFn: (row: Row) => column.sortValue?.(row) ?? undefined,
      enableSorting: Boolean(column.sortValue),
      enableHiding: column.canHide !== false,
      sortFn: byValue,
      sortUndefined: "last",
      sortDescFirst: column.largestFirst ?? false,
    }));
  }, [columns]);

  function changeSort(next: DataSort) {
    if (onSortChange) return onSortChange(next);
    setOwnSort(next);
    setOwnPage(1);
  }
  function changePage(next: number) {
    if (onPageChange) return onPageChange(next);
    setOwnPage(next);
  }
  /** Saves a new choice of columns. `null` goes back to the usual ones. */
  function changeColumns(next: ColumnVisibilityState | null) {
    if (!columnsKey) return;
    saveChoice(columnsKey, next);
    // Rows must not stay sorted by a column that is no longer in view.
    if (sort && (next ?? usual)[sort.column] === false) changeSort(null);
  }

  const table = useTable({
    features,
    columns: definitions,
    data: rows,
    getRowId: rowId,
    state: { sorting, pagination, rowSelection: ticked, columnVisibility: visibility },
    onSortingChange: (updater) => {
      const first = functionalUpdate(updater, sorting)[0];
      changeSort(first ? { column: first.id, descending: first.desc } : null);
    },
    onPaginationChange: (updater) => changePage(functionalUpdate(updater, pagination).pageIndex + 1),
    onRowSelectionChange: (updater) => setTicked((before) => functionalUpdate(updater, before)),
    onColumnVisibilityChange: (updater) => changeColumns(functionalUpdate(updater, visibility)),
    enableRowSelection: selectable,
    enableMultiSort: false,
    autoResetPageIndex: false,
  });

  // Each visible column, as this file describes it and as TanStack Table handles it.
  const shown = table.getVisibleLeafColumns().flatMap((handle) => {
    const column = byId.get(handle.id);
    return column ? [{ column, handle }] : [];
  });
  const sortable = shown.filter(({ handle }) => handle.getCanSort());
  const pageRows = table.getRowModel().rows;
  const tickedIds = Object.keys(ticked);
  const allOnPage = table.getIsAllPageRowsSelected();
  const someOnPage = table.getIsSomePageRowsSelected();
  const clearTicks = () => setTicked({});

  // What is in view, in words: shown above the table and read out when it changes.
  const [one, many] = noun;
  const total = rows.length;
  const counted = `${total} ${total === 1 ? one : many}`;
  const summary =
    pageCount > 1
      ? `Showing ${(page - 1) * pageSize + 1} to ${Math.min(page * pageSize, total)} of ${counted}`
      : outOf !== undefined && outOf !== total
        ? `${total} of ${outOf} ${outOf === 1 ? one : many}`
        : counted;
  const sortedBy = sort ? byId.get(sort.column) : undefined;
  const sortedWords = sortedBy ? `sorted by ${sortedBy.label}, ${(sortedBy.sortWords ?? defaultSortWords)[sortDescending ? 1 : 0]}` : "";
  const spoken = total === 0 ? `No ${many} to show.` : `${summary}${sortedWords ? `, ${sortedWords}` : ""}.`;

  function goToPage(next: number) {
    if (next < 1 || next > pageCount) return;
    changePage(next);
    // The new page starts at its first row, so bring the start of the rows into view when it has scrolled away.
    const box = top.current;
    if (box && box.getBoundingClientRect().top < 0) box.scrollIntoView();
  }

  /** Puts keyboard focus on the rows, for a button that goes when it is pressed. Without it the keyboard would start again at the top of the page. */
  function focusRows() {
    const rowsInView = [wideRows.current, blocks.current, nothing.current].find((element) => element?.getClientRects().length);
    rowsInView?.focus({ preventScroll: true });
  }

  const answer = notice ? (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">{notice}</div>
      {onCloseNotice ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close this message"
          onClick={() => {
            focusRows();
            onCloseNotice();
          }}
        >
          <X aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  ) : null;

  // The blocks of a phone: the picture, the heading with what sits under it, then one labelled line for each other column.
  const media = shown.find(({ column }) => column.place === "media");
  const title = shown.find(({ column }) => column.place === "title");
  const asides = shown.filter(({ column }) => column.place === "aside");
  const lines = shown.filter(({ column }) => !column.place);

  return (
    <div className="flex flex-col gap-3">
      {toolbar}
      <Announcer message={spoken} />
      <Announcer message={tickedIds.length > 0 ? `${tickedIds.length} selected.` : ""} />

      {total === 0 ? (
        <>
          {answer}
          <div ref={nothing} tabIndex={-1} className="py-6">
            {empty}
          </div>
        </>
      ) : (
        <div ref={top} className="flex flex-col gap-3">
          {/* The buttons for the ticked rows and the answer to an action stay in view while the list is scrolled. */}
          {tickedIds.length > 0 || answer ? (
            <StickyBar className="sticky top-0 z-(--z-header) -mx-1 flex flex-col gap-3 bg-background/95 px-1 py-2 backdrop-blur-sm">
              {tickedIds.length > 0 ? (
                <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-2">
                  <p className="font-semibold">{tickedIds.length} selected</p>
                  {bulkActions?.({ ids: tickedIds, clear: clearTicks })}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-h-11"
                    onClick={() => {
                      focusRows();
                      clearTicks();
                    }}
                  >
                    Untick all
                  </Button>
                </div>
              ) : null}
              {answer}
            </StickyBar>
          ) : null}

          {/* How many rows there are, and the controls of the table. The buttons for ticked rows take its place. */}
          {tickedIds.length === 0 ? (
            <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
              {/* On a phone a line of its own, or the list to sort by is too narrow for its words. */}
              <p className={cn("text-muted", sortable.length > 0 && "max-md:basis-full")}>{summary}</p>
              <div className="flex min-w-0 grow basis-64 items-end justify-end gap-2">
                {/* A phone has no column headings to press, so the sorting is a list to choose from. */}
                {sortable.length > 0 ? (
                  <Field label="Sort by" className="min-w-0 flex-1 md:hidden">
                    <Select
                      value={sort ? `${sort.column}:${sort.descending ? "down" : "up"}` : ""}
                      onChange={(event) => {
                        const [column, way] = event.target.value.split(":");
                        changeSort(column ? { column, descending: way === "down" } : null);
                      }}
                    >
                      <option value="">{usualOrder}</option>
                      {sortable.map(({ column }) => (
                        <Fragment key={column.id}>
                          <option value={`${column.id}:up`}>{`${column.label}: ${(column.sortWords ?? defaultSortWords)[0]}`}</option>
                          <option value={`${column.id}:down`}>{`${column.label}: ${(column.sortWords ?? defaultSortWords)[1]}`}</option>
                        </Fragment>
                      ))}
                    </Select>
                  </Field>
                ) : null}
                {columnsKey ? (
                  <ColumnsMenu
                    choices={columns.filter((column) => column.canHide !== false).map((column) => ({ id: column.id, label: column.label, shown: visibility[column.id] !== false }))}
                    changed={columns.some((column) => visibility[column.id] !== usual[column.id])}
                    onToggle={(id, show) => table.getColumn(id)?.toggleVisibility(show)}
                    onReset={() => changeColumns(null)}
                  />
                ) : null}
              </div>
            </div>
          ) : null}

          {/* From 768 px: a table, which scrolls inside this box when it is wider than the screen. */}
          <div
            ref={wideRows}
            role="region"
            aria-label={`${label}, table`}
            tabIndex={0}
            data-scrolled={scrolled ? "" : undefined}
            onScroll={(event) => setScrolled(event.currentTarget.scrollLeft > 0)}
            className="group/scroll hidden overflow-x-auto md:block"
          >
            <table className="type-studio-table w-full border-separate border-spacing-0">
              <caption className="sr-only">{label}</caption>
              <thead>
                <tr>
                  {selectable ? (
                    <th scope="col" className={cn(headCell, stuck, "left-0 w-11 min-w-11 px-0")}>
                      <TickBox label={`Select every ${one} on this page`} checked={allOnPage} partly={someOnPage && !allOnPage} onChange={table.getToggleAllPageRowsSelectedHandler()} />
                    </th>
                  ) : null}
                  {shown.map(({ column, handle }) => {
                    const direction = handle.getIsSorted();
                    return (
                      <th
                        key={column.id}
                        scope="col"
                        aria-sort={handle.getCanSort() ? (direction === "asc" ? "ascending" : direction === "desc" ? "descending" : "none") : undefined}
                        className={cn(headCell, column.align === "end" && "text-right", column.pinned && cn(stuck, pinnedEdge, selectable ? "left-11" : "left-0"))}
                      >
                        {handle.getCanSort() ? (
                          <button
                            type="button"
                            onClick={handle.getToggleSortingHandler()}
                            className={cn(
                              "inline-flex min-h-11 items-center gap-1.5 font-semibold transition-colors duration-(--duration-micro) hover:text-accent-strong focus-visible:-outline-offset-2",
                              direction && "text-accent-strong",
                              column.align === "end" && "flex-row-reverse",
                            )}
                          >
                            {column.label}
                            {direction === "asc" ? (
                              <ArrowUp className="size-3.5 shrink-0" aria-hidden="true" />
                            ) : direction === "desc" ? (
                              <ArrowDown className="size-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <ChevronsUpDown className="size-3.5 shrink-0 opacity-60" aria-hidden="true" />
                            )}
                          </button>
                        ) : (
                          <span className="inline-flex min-h-11 items-center">{column.label}</span>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={row.id} data-ticked={row.getIsSelected() ? "" : undefined} className="group/row">
                    {selectable ? (
                      <td className={cn(bodyCell, stuck, "left-0 w-11 min-w-11 px-0 py-0")}>
                        <TickBox label={`Select ${rowName(row.original)}`} checked={row.getIsSelected()} onChange={row.getToggleSelectedHandler()} />
                      </td>
                    ) : null}
                    {shown.map(({ column }) => (
                      <td
                        key={column.id}
                        className={cn(bodyCell, column.wrap ? "min-w-44 lg:min-w-48" : "whitespace-nowrap", column.align === "end" && "text-right", column.pinned && cn(stuck, pinnedEdge, selectable ? "left-11" : "left-0"))}
                      >
                        {column.cell(row.original)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* On a phone: one block for each row, every value with its column label. */}
          <ul ref={blocks} tabIndex={-1} aria-label={label} className="type-studio-table border-t border-line md:hidden">
            {pageRows.map((row) => (
              <li key={row.id} data-ticked={row.getIsSelected() ? "" : undefined} className="flex gap-3 border-b border-line py-3 data-[ticked]:bg-surface">
                {selectable ? (
                  // The box has 10 px of its own around it, so less is needed beside it.
                  <div className="-mr-2 shrink-0">
                    <TickBox label={`Select ${rowName(row.original)}`} checked={row.getIsSelected()} onChange={row.getToggleSelectedHandler()} />
                  </div>
                ) : null}
                {media ? <div className="shrink-0">{media.column.cell(row.original)}</div> : null}
                <div className="min-w-0 flex-1">
                  <div className="type-studio-body font-medium">{title ? title.column.cell(row.original) : rowName(row.original)}</div>
                  {asides.length > 0 ? (
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {asides.map(({ column }) => (
                        <div key={column.id}>{column.cell(row.original)}</div>
                      ))}
                    </div>
                  ) : null}
                  {lines.length > 0 ? (
                    <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
                      {lines.map(({ column }) => (
                        <Fragment key={column.id}>
                          <dt className="text-muted">{column.label}</dt>
                          <dd className="min-w-0">{column.cell(row.original)}</dd>
                        </Fragment>
                      ))}
                    </dl>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>

          {pageCount > 1 ? (
            <nav aria-label={`Pages of ${many}`} className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-muted">
                Page {page} of {pageCount}
              </p>
              <div className="flex gap-2">
                {/* A button at the end of the pages keeps the focus: it is marked as unavailable instead of being switched off. */}
                <Button variant="outline" size="sm" className="min-h-11" aria-disabled={page <= 1} onClick={() => goToPage(page - 1)}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" className="min-h-11" aria-disabled={page >= pageCount} onClick={() => goToPage(page + 1)}>
                  Next
                </Button>
              </div>
            </nav>
          ) : null}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Small parts.                                                                */
/* -------------------------------------------------------------------------- */

/**
 * The table's own tick box: no words beside it, the full 44 px to press, and
 * a dash when only some of the rows are ticked.
 */
function TickBox({ label, checked, partly = false, onChange }: { label: string; checked: boolean; partly?: boolean; onChange: ChangeEventHandler<HTMLInputElement> }) {
  return (
    <label className="relative grid size-11 cursor-pointer place-items-center">
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={onChange}
        ref={(box) => {
          if (box) box.indeterminate = partly;
        }}
        className={cn(
          "peer size-6 appearance-none rounded-(--radius-field) border border-control bg-surface",
          "transition-[background-color,border-color] duration-(--duration-micro)",
          "hover:border-gold checked:border-gold checked:bg-gold indeterminate:border-gold indeterminate:bg-gold",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        )}
      />
      <Check aria-hidden="true" strokeWidth={3} className="pointer-events-none absolute size-4 text-button-text opacity-0 peer-checked:opacity-100 peer-indeterminate:opacity-0" />
      <Minus aria-hidden="true" strokeWidth={3} className="pointer-events-none absolute size-4 text-button-text opacity-0 peer-indeterminate:opacity-100" />
    </label>
  );
}

type ColumnChoice = { id: string; label: string; shown: boolean };

/** The Columns button and its small menu of tick boxes, one for each column that may be hidden. */
function ColumnsMenu({ choices, changed, onToggle, onReset }: { choices: ColumnChoice[]; changed: boolean; onToggle: (id: string, show: boolean) => void; onReset: () => void }) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button variant="outline" className="shrink-0 px-4 py-2 md:min-h-11">
          <Columns3 aria-hidden="true" />
          Columns
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label="Columns to show"
          align="end"
          sideOffset={8}
          collisionPadding={16}
          className={cn(
            "z-(--z-floating) max-h-(--radix-popover-content-available-height) w-64 overflow-y-auto rounded-(--radius-card) bg-surface-raised p-4 text-foreground shadow-menu outline-none",
            "duration-(--duration-component) ease-(--ease-luxury) data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0",
          )}
        >
          <fieldset>
            <legend className="type-studio-heading">Columns to show</legend>
            {choices.map((choice) => (
              <Checkbox key={choice.id} checked={choice.shown} onChange={(event) => onToggle(choice.id, event.target.checked)}>
                {choice.label}
              </Checkbox>
            ))}
          </fieldset>
          {changed ? (
            <Button variant="ghost" size="sm" className="mt-2 min-h-11" onClick={onReset}>
              Back to the usual columns
            </Button>
          ) : null}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * Tells a screen reader what changed, a moment after it settles: typing in a
 * search box is then not interrupted by a count for every letter. Nothing is
 * read out when the page opens.
 */
function Announcer({ message }: { message: string }) {
  const [said, setSaid] = useState(message);
  useEffect(() => {
    const timer = window.setTimeout(() => setSaid(message), 700);
    return () => window.clearTimeout(timer);
  }, [message]);
  return (
    <p role="status" className="sr-only">
      {said}
    </p>
  );
}
