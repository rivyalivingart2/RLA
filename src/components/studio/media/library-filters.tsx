"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useRef } from "react";
import { counted } from "@/components/studio/format";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { mediaFilters, searchLimit, wholeLibrary, type FilterKey, type MediaView } from "@/features/media/list-view";

type LibraryFiltersProps = {
  view: MediaView;
  /** What stands in the search box. The list follows when the typing pauses. */
  typed: string;
  onType: (text: string) => void;
  /** Shows another part of the library. It starts again at page 1. */
  onChange: (change: Partial<MediaView>) => void;
  /** How many items match, or nothing while the server is being asked. */
  total?: number;
};

/** The search box and the filters of the library. Those in use are named underneath, each with a way to take it off. */
export function LibraryFilters({ view, typed, onType, onChange, total }: LibraryFiltersProps) {
  const block = useRef<HTMLDivElement>(null);
  const inUse = mediaFilters.flatMap(({ key, choices }) => {
    const choice = choices.find(([value]) => value === view[key]);
    return choice ? [{ key, text: choice[1] }] : [];
  });
  const none: Pick<MediaView, FilterKey> = { kind: wholeLibrary.kind, source: wholeLibrary.source, use: wholeLibrary.use, shows: wholeLibrary.shows };

  /** Takes filters away by a button that goes with them. Keyboard focus moves to this block, not into the search box: that would bring up a phone's keyboard. */
  const takeAway = (without: Partial<MediaView>) => {
    block.current?.focus({ preventScroll: true });
    onChange(without);
  };

  const fields = mediaFilters.map(({ key, label, every, choices }) => (
    <Field key={key} label={label}>
      {/* Narrower sides than usual, so that no choice is cut off where four stand in a row. */}
      <Select className="pl-3 pr-9" value={view[key]} onChange={(event) => onChange({ [key]: choices.find(([value]) => value === event.target.value)?.[0] ?? "" })}>
        <option value="">{every}</option>
        {choices.map(([value, words]) => (
          <option key={value} value={value}>
            {words}
          </option>
        ))}
      </Select>
    </Field>
  ));

  return (
    <div ref={block} role="group" aria-label="Search and filters" tabIndex={-1} className="flex flex-col gap-3">
      <div className="grid gap-3 md:grid-cols-4 md:items-end xl:grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(0,1fr))]">
        <Field label="Search by description or file name" className="md:col-span-4 xl:col-span-1">
          <Input type="search" value={typed} onChange={(event) => onType(event.target.value)} maxLength={searchLimit} autoComplete="off" enterKeyHint="search" />
        </Field>
        <div className="hidden md:contents">{fields}</div>
        {/* On a phone the filters are behind one button, in a sheet that rises from the bottom. */}
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" className="md:hidden">
              <SlidersHorizontal aria-hidden="true" />
              {inUse.length > 0 ? `Filters (${inUse.length})` : "Filters"}
            </Button>
          </DialogTrigger>
          <DialogContent title="Filters" closeLabel="Close the filters">
            <div className="flex flex-col gap-4 pb-1">
              {fields}
              <div className="flex flex-wrap gap-3 *:grow">
                <DialogClose asChild>
                  <Button>{total === undefined ? "Show the items" : `Show ${counted(total, "item", "items")}`}</Button>
                </DialogClose>
                {inUse.length > 0 ? (
                  <Button variant="ghost" onClick={() => onChange(none)}>
                    Clear filters
                  </Button>
                ) : null}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {view.q.trim() || inUse.length > 0 ? (
        <ul aria-label="Filters in use" className="flex flex-wrap items-center gap-2">
          {[...(view.q.trim() ? [{ key: "q" as const, text: `Search: ${view.q.trim()}` }] : []), ...inUse].map(({ key, text }) => (
            <li key={key}>
              <button
                type="button"
                aria-label={`Remove the filter ${text}`}
                onClick={() => takeAway({ [key]: "" })}
                className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-(--radius-button) border border-line px-3 text-left text-(length:--text-small) transition-colors duration-(--duration-micro) hover:border-gold hover:text-accent-strong"
              >
                <span className="min-w-0 wrap-anywhere">{text}</span>
                <X aria-hidden="true" className="size-4 shrink-0" />
              </button>
            </li>
          ))}
          <li>
            <Button variant="ghost" size="sm" className="min-h-11" onClick={() => takeAway({ q: "", ...none })}>
              Clear filters
            </Button>
          </li>
        </ul>
      ) : null}
    </div>
  );
}
