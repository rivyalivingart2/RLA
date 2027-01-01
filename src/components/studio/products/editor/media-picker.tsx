"use client";

import { Check, ImagePlus } from "lucide-react";
import { useEffect, useRef, useState, useTransition, type RefObject } from "react";
import { counted } from "@/components/studio/format";
import { useWindow } from "@/components/studio/use-window";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { StudioMedia } from "@/features/media/studio";
import { docLimits } from "@/features/products/doc";
import { searchMediaAction } from "@/features/products/studio-actions";
import { loginEnded } from "@/lib/auth/constants";
import { cn } from "@/lib/utils";
import { Thumb } from "./thumb";

/** The most pictures one search brings: the server's own limit (`mediaSearchLimit`). */
const searchLimit = 60;

type MediaPickerProps = {
  /** The library ids of the pictures the product has already. They are not offered again. */
  used: string[];
  /** How many more pictures the product may take. */
  room: number;
  onAdd: (pictures: StudioMedia[]) => void;
  /** The "Add pictures" button, for whoever needs to put keyboard focus on it. */
  buttonRef?: RefObject<HTMLButtonElement | null>;
};

/**
 * The "Add pictures" button and the window it opens: the library's pictures
 * that the product does not use yet, newest first, with a search box. Tick
 * some, then add them together.
 */
export function MediaPicker({ used, room, onAdd, buttonRef }: MediaPickerProps) {
  // A window left open is gone when the person comes back to the page.
  const [open, setOpen, life] = useWindow();
  const [search, setSearch] = useState("");
  /** What the last search brought. Null until the first answer. */
  const [found, setFound] = useState<StudioMedia[] | null>(null);
  /** Why the last search brought nothing back, in words. */
  const [failed, setFailed] = useState<string | null>(null);
  const [chosen, setChosen] = useState<StudioMedia[]>([]);
  const [looking, startLooking] = useTransition();
  const searchBox = useRef<HTMLInputElement>(null);
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Counts the searches, so a slow answer to an earlier one is not shown over a later one. */
  const asked = useRef(0);

  useEffect(() => () => clearTimeout(wait.current), []);

  const look = (text: string) => {
    asked.current += 1;
    const mine = asked.current;
    startLooking(async () => {
      try {
        const pictures = await searchMediaAction({ search: text.trim().slice(0, 100), limit: searchLimit });
        if (asked.current !== mine) return;
        if (pictures) setFound(pictures);
        setFailed(pictures ? null : loginEnded);
      } catch {
        if (asked.current === mine) setFailed("The library could not be read. Check your connection and search again.");
      }
    });
  };

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    clearTimeout(wait.current);
    if (next) {
      setSearch("");
      setChosen([]);
      setFound(null);
      setFailed(null);
      look("");
    } else {
      // An answer still on its way is for a window that has closed.
      asked.current += 1;
    }
  };

  /** Searches a moment after the typing stops, not at every letter. */
  const onSearch = (text: string) => {
    setSearch(text);
    clearTimeout(wait.current);
    wait.current = setTimeout(() => look(text), 350);
  };

  const offered = (found ?? []).filter((picture) => !used.includes(picture.id));
  const full = chosen.length >= room;
  const isChosen = (picture: StudioMedia) => chosen.some((candidate) => candidate.id === picture.id);
  /** Ticks a picture, or takes its tick away. Worked out from the ticks as they stand, so two quick presses both count. */
  const toggle = (picture: StudioMedia) =>
    setChosen((before) => (before.some((candidate) => candidate.id === picture.id) ? before.filter((candidate) => candidate.id !== picture.id) : before.length >= room ? before : [...before, picture]));

  const state =
    failed ??
    (found === null
      ? "Looking in the library…"
      : offered.length > 0
        ? `${counted(offered.length, "picture", "pictures")}.${found.length >= searchLimit ? " The library has more: search to find them." : ""}`
        : search.trim()
          ? "No picture that this product does not use already matches the search."
          : found.length > 0
            ? "This product already uses every picture of the library."
            : "The library has no pictures yet.");

  return (
    <Dialog key={life} open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button ref={buttonRef} variant="outline" size="sm" className="min-h-11 self-start">
          <ImagePlus aria-hidden="true" />
          Add pictures
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Add pictures"
        description="Pictures of the library that this product does not use yet. Tick the ones to add."
        closeLabel="Close"
        className="sm:w-[min(var(--container-text),calc(100vw-3rem))]"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          searchBox.current?.focus();
        }}
      >
        <div className="flex flex-col gap-4">
          <Field label="Search the library" hint="Words from a picture's description or file name.">
            <Input ref={searchBox} type="search" value={search} onChange={(event) => onSearch(event.target.value)} maxLength={100} autoComplete="off" />
          </Field>
          <p role="status" aria-busy={looking || undefined} className={cn("text-(length:--text-small)", failed ? "text-error" : "text-muted")}>
            {state}
          </p>

          {offered.length > 0 ? (
            <ul role="list" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {offered.map((picture) => {
                const on = isChosen(picture);
                const blocked = full && !on;
                return (
                  <li key={picture.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      aria-disabled={blocked || undefined}
                      onClick={() => toggle(picture)}
                      className={cn(
                        "relative flex h-full w-full flex-col gap-2 rounded-(--radius-card) border p-2 text-left transition-colors duration-(--duration-micro)",
                        on ? "border-gold bg-surface" : "border-line hover:border-line-strong",
                        blocked && "cursor-default opacity-50 hover:border-line",
                      )}
                    >
                      <Thumb picture={picture} sizes="(min-width: 640px) 200px, 45vw" className="aspect-square w-full" />
                      <span className="line-clamp-3 text-(length:--text-small) leading-snug wrap-anywhere">{picture.alt.en.trim() || "No description yet"}</span>
                      {picture.visualization ? <span className="type-caption">Design visualization</span> : null}
                      {on ? (
                        <span aria-hidden="true" className="absolute right-3 top-3 grid size-6 place-items-center rounded-full bg-gold text-button-text">
                          <Check className="size-4" strokeWidth={3} />
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {/* Set a little below the edge, so no sliver of a picture shows under it while the list is scrolled. */}
          <div className="sticky -bottom-3 -mx-2 -mb-2 flex flex-wrap items-center gap-3 bg-surface-raised px-2 pb-5 pt-3">
            <Button
              size="sm"
              className="min-h-11"
              aria-disabled={chosen.length === 0 || undefined}
              onClick={() => {
                if (chosen.length === 0) return;
                onAdd(chosen);
                onOpenChange(false);
              }}
            >
              {chosen.length === 0 ? "Add pictures" : `Add ${counted(chosen.length, "picture", "pictures")}`}
            </Button>
            <Button variant="ghost" size="sm" className="min-h-11" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            {full ? <p className="text-(length:--text-small) text-muted">A product may have up to {docLimits.images} pictures, so no more can be ticked.</p> : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
