"use client";

import { Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { focusIsLost, useQuestion } from "@/components/studio/confirm-dialog";
import { MB } from "@/components/studio/format";
import { Button } from "@/components/ui/button";
import type { MediaItem } from "@/features/media/studio";
import { acceptedFiles, uploadLimits } from "@/features/media/rules";
import { cn } from "@/lib/utils";
import { noRoomFor, type Storage } from "./storage-line";
import { isOpen, isReady, missingIn, type UploadRow } from "./upload-queue";
import { UploadItem } from "./upload-item";
import type { Uploads } from "./use-upload";

type UploadAreaProps = {
  /** From `useUploads()`. The page keeps it, so that it can ask before it throws unfinished files away. */
  uploads: Uploads;
  /** Takes pictures only. Give `useUploads` the same. */
  only?: "image";
  /** True in a window that has a main button of its own, so that this one steps back. */
  quiet?: boolean;
  /** What the button says. */
  label?: string;
  /** Where files can be dropped, in words. They are taken anywhere on the screen. */
  dropWords?: string;
  /** How full the store is, for better words when there is no room left. */
  storage?: Storage;
  /** What to say beside "Added", such as where the item is now. */
  noteOn?: (item: MediaItem) => string | undefined;
  /** Gives each added item a link to its own page. */
  withLinks?: boolean;
  /** How much room there is, in the same strip. */
  children?: ReactNode;
  className?: string;
};

/**
 * Where pictures and videos come into the library: choose files or drop them,
 * describe each while it is being sent, and add it. The library screen and
 * the picture window of the product editor both use it.
 */
export function UploadArea({ uploads, only, quiet = false, label = "Choose files", dropWords = "or drop them anywhere on this page", storage, noteOn, withLinks = false, children, className }: UploadAreaProps) {
  const { rows, news, queue } = uploads;
  const chooser = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const section = useRef<HTMLElement>(null);
  const over = useDrop((files) => queue.add(files));
  const [ask, questionWindow] = useQuestion();
  /** The files that were ready when "Add all" was pressed, to say what became of them. */
  const [together, setTogether] = useState<readonly string[]>([]);

  const open = rows.filter(isOpen);
  const unanswered = open.filter((row) => row.visualization === null && row.phase !== "adding");
  const ready = open.filter((row) => isReady(row) && !row.wanted && row.phase !== "adding");
  const stopped = open.filter((row) => row.phase === "stopped");
  const crowded = open.filter((row) => row.phase !== "checking" && row.phase !== "waiting").length >= uploadLimits.waiting;

  /** What had keyboard focus last in the list, with its row, and the rows as they stood before the latest change. */
  const held = useRef<{ element: HTMLElement; key?: string } | undefined>(undefined);
  const before = useRef<readonly UploadRow[]>(rows);
  useEffect(() => {
    const was = before.current;
    before.current = rows;
    if (!held.current || held.current.element.isConnected) return;
    const { key } = held.current;
    held.current = undefined;
    // What had the focus is gone, as its file was added or removed. The keyboard carries on with the next file. Somebody who is elsewhere by now stays there.
    if (!focusIsLost()) return;
    const list = section.current;
    const quietly = { preventScroll: true };
    const now = rows.find((row) => row.key === key);
    const place = was.findIndex((row) => row.key === key);
    const next = place < 0 ? undefined : was.slice(place + 1).flatMap((row) => rows.find((other) => other.key === row.key && isOpen(other)) ?? [])[0];
    if (now && isOpen(now)) rowOf(list, now.key)?.focus(quietly);
    else if (next) focusOn(list, next, quietly);
    else if (now) rowOf(list, now.key)?.focus(quietly);
    else (list ?? button.current)?.focus(quietly);
  });

  // These three stay the same functions, so that a file is drawn again only for a change of its own.
  const add = useCallback(
    (keys: readonly string[]) => {
      const first = queue.submit(keys);
      const row = queue.get().rows.find((candidate) => candidate.key === first);
      if (row) focusOn(section.current, row);
    },
    [queue],
  );
  const addOne = useCallback(
    (key: string) => {
      setTogether([]);
      add([key]);
    },
    [add],
  );
  const remove = useCallback(
    (key: string) => {
      const row = queue.get().rows.find((candidate) => candidate.key === key);
      if (!row || !isOpen(row) || !row.alt.trim()) return queue.remove(key);
      ask({ title: "Remove this file?", text: `${row.name} is not in the library yet. What you wrote about it goes too.`, confirm: "Remove the file", cancel: "Keep it", danger: true }, () => queue.remove(key));
    },
    [queue, ask],
  );

  const limits = `Pictures: JPG, PNG or WebP, up to ${uploadLimits.imageBytes / MB} MB, at least ${uploadLimits.minSide} pixels a side.${only ? "" : ` Videos: MP4 or WebM, up to ${uploadLimits.videoBytes / MB} MB.`}`;

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 rounded-(--radius-card) border p-4 transition-colors duration-(--duration-micro)", over ? "border-gold bg-surface" : "border-dashed border-line-strong")}>
        <input
          ref={chooser}
          type="file"
          multiple
          hidden
          accept={only ? acceptedFiles.image : `${acceptedFiles.image},${acceptedFiles.video}`}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            // Emptied, so that the same file can be chosen again after it was removed.
            event.target.value = "";
            queue.add(files);
          }}
        />
        <Button ref={button} variant={quiet ? "outline" : "primary"} size="sm" className="min-h-11" onClick={() => chooser.current?.click()}>
          <Upload aria-hidden="true" />
          {label}
        </Button>
        {/* Nobody drags files with a finger. */}
        <p className="hidden text-muted pointer-fine:block">{over ? <span className="font-semibold text-accent-strong">Drop to add</span> : dropWords}</p>
        {children}
        <p className="type-caption basis-full">{limits}</p>
      </div>

      <p role="status" className="sr-only">
        {news}
      </p>

      {rows.length > 0 ? (
        <section
          ref={section}
          aria-label="Files being added"
          tabIndex={-1}
          onFocus={(event) => {
            held.current = { element: event.target, key: event.target.closest<HTMLElement>("[data-row]")?.dataset.row };
          }}
        >
          {unanswered.length > 1 ? (
            <div className="mb-2 flex flex-wrap gap-3">
              <Button variant="outline" size="sm" className="min-h-11" onClick={() => queue.markRest(true)}>
                Mark the rest as design visualizations
              </Button>
              <Button variant="outline" size="sm" className="min-h-11" onClick={() => queue.markRest(false)}>
                Mark the rest as real photographs{only ? "" : " and films"}
              </Button>
            </div>
          ) : null}

          <ul role="list">
            {rows.map((row) => (
              <UploadItem
                key={row.key}
                row={row}
                queue={queue}
                crowded={crowded}
                onAdd={addOne}
                onRemove={remove}
                // The page's own figure can be older than the server's answer. Where it would not explain the refusal, the server's words stand.
                error={row.full && storage && storage.usedBytes + row.size > storage.capBytes ? noRoomFor(storage) : undefined}
                note={row.item ? noteOn?.(row.item) : undefined}
                href={withLinks && row.item ? `/studio/media/${row.item.id}` : undefined}
              />
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4 empty:hidden">
            {open.length > 1 ? (
              <Button
                variant="outline"
                size="sm"
                className="min-h-11"
                onClick={() => {
                  // With none ready, every file says what it still needs.
                  const keys = (ready.length > 0 ? ready : open).map((row) => row.key);
                  setTogether(ready.length > 0 ? keys : []);
                  add(keys);
                }}
              >
                {`Add all that are ready (${ready.length})`}
              </Button>
            ) : null}
            {stopped.length > 1 ? (
              <Button variant="outline" size="sm" className="min-h-11" onClick={() => stopped.forEach((row) => queue.again(row.key))}>
                {`Try all ${stopped.length} again`}
              </Button>
            ) : null}
            {open.length === 0 ? (
              <Button variant="ghost" size="sm" className="min-h-11" onClick={() => queue.clear()}>
                Clear this list
              </Button>
            ) : null}
            <TogetherNote rows={rows} keys={together} />
          </div>
        </section>
      ) : null}
      {questionWindow}
    </div>
  );
}

/** The place of a file in the list on the screen. */
const rowOf = (list: HTMLElement | null, key: string) => list?.querySelector<HTMLElement>(`[data-row="${key}"]`);

/** Puts keyboard focus on what a file still needs: its description, or else what it shows. */
function focusOn(list: HTMLElement | null, row: UploadRow, options?: FocusOptions): void {
  const field = !missingIn(row).alt && row.visualization === null ? "input[type=radio]" : "textarea";
  rowOf(list, row.key)?.querySelector<HTMLElement>(field)?.focus(options);
}

/** After "Add all": how many are in the library, and what the others still need. */
function TogetherNote({ rows, keys }: { rows: readonly UploadRow[]; keys: readonly string[] }) {
  const added = keys.filter((key) => rows.some((row) => row.key === key && row.phase === "added")).length;
  const going = rows.filter((row) => keys.includes(row.key) && row.wanted && row.phase !== "stopped" && isOpen(row)).length;
  if (added + going === 0) return null;
  const count = (test: (row: UploadRow) => unknown) => rows.filter((row) => isOpen(row) && test(row)).length;
  const words = count((row) => missingIn(row).alt);
  const choice = count((row) => !missingIn(row).alt && missingIn(row).visualization);
  const needs = (number: number, what: string) => (number > 0 ? ` ${number} still ${number === 1 ? "needs" : "need"} ${what}.` : "");
  return (
    <p className="text-muted">
      {going > 0 ? `Adding, ${added} of ${added + going} done.` : `${added} added.`}
      {needs(words, "a description")}
      {needs(choice, "an answer to what it shows")}
    </p>
  );
}

/**
 * Takes files dropped anywhere on the screen, and says while some are held
 * over it. The browser's own answer to a drop, opening the file in place of
 * the page, is always stopped: it would cost everything typed.
 */
function useDrop(onFiles: (files: File[]) => void): boolean {
  const [over, setOver] = useState(false);
  const take = useRef(onFiles);
  useEffect(() => {
    take.current = onFiles;
  });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A picture of this page that is dragged looks like a file too.
    let ours = false;
    const has = (event: DragEvent) => !ours && Boolean(event.dataTransfer?.types.includes("Files"));
    const away = () => {
      clearTimeout(timer);
      setOver(false);
    };
    const onDragStart = () => {
      ours = true;
    };
    const onDragEnd = () => {
      ours = false;
    };
    const onDragOver = (event: DragEvent) => {
      if (!has(event)) return;
      event.preventDefault();
      setOver(true);
      // The browser repeats this while files are held over the page, and says nothing reliable when they leave.
      clearTimeout(timer);
      timer = setTimeout(away, 700);
    };
    const onDrop = (event: DragEvent) => {
      if (!has(event)) return;
      event.preventDefault();
      away();
      take.current([...(event.dataTransfer?.files ?? [])]);
    };
    window.addEventListener("dragstart", onDragStart);
    window.addEventListener("dragend", onDragEnd);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    return () => {
      away();
      window.removeEventListener("dragstart", onDragStart);
      window.removeEventListener("dragend", onDragEnd);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
    };
  }, []);

  return over;
}
