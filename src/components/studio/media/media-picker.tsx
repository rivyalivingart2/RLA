"use client";

import { Check, ImagePlus } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition, type ReactElement, type ReactNode, type RefObject } from "react";
import { focusIsLost, useQuestion } from "@/components/studio/confirm-dialog";
import { Thumb } from "@/components/studio/editor/thumb";
import { counted } from "@/components/studio/format";
import { LeaveGuard } from "@/components/studio/leave-guard";
import { LoginLink } from "@/components/studio/login-link";
import { useWindow } from "@/components/studio/use-window";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { StudioMedia } from "@/features/media/studio";
import { searchMediaAction } from "@/features/media/studio-actions";
import { loginEnded } from "@/lib/auth/constants";
import { cn } from "@/lib/utils";
import { UploadArea } from "./upload-area";
import { useUploads } from "./use-upload";
import { shows } from "./words";

/*
 * The window that opens the library from the middle of something: a place to
 * upload new pictures, and the library's own, newest first, with a search box.
 * It offers pictures only, unless it is asked for `films` as well. Where only a
 * real photograph may stand, `onlyReal` says why, and the design visualizations
 * are shown after the others and cannot be chosen.
 *
 * - <MediaPicker> is the "Add pictures" button for a list: tick some, then add
 *   them together. What the list has already is not offered again.
 * - usePicturePicker() is for one picture, asked for by any button: the cover
 *   of an article, a picture of the home page, a picture inside a text. What is
 *   used there already is marked, and may be chosen again.
 *
 * A new picture is ticked as soon as it is in the library.
 */

/** The most pictures one search brings: the server's own limit (`mediaSearchLimit`). */
const searchLimit = 60;

type PictureWindowOptions = {
  /** The person who is logged in. */
  staffId: string;
  /** What the pictures are for, as in "This product already uses every picture of the library": product, article. */
  what: string;
  /** The library ids of the pictures used there already. */
  used: string[];
  /** The most pictures a list may have. Left out, one picture is chosen. */
  most?: number;
  /** Films as well. Only a creation has a place for them. */
  films?: boolean;
  /** Why a design visualization cannot be chosen here, as a sentence. Left out, it can. */
  onlyReal?: string;
  onAdd: (pictures: StudioMedia[]) => void;
};

/** The window, and what opens it: a `trigger` handed to `draw`, or a call of `show`. */
function usePictureWindow({ staffId, what, used, most, films = false, onlyReal, onAdd }: PictureWindowOptions): { show: () => void; draw: (trigger?: ReactElement) => ReactNode } {
  // A window left open is gone when the person comes back to the page.
  const [open, setOpen, life] = useWindow();
  const [search, setSearch] = useState("");
  /** What the last search brought. Null until the first answer. */
  const [found, setFound] = useState<StudioMedia[] | null>(null);
  /** Why the last search brought nothing back, in words. */
  const [failed, setFailed] = useState<string | null>(null);
  const [chosen, setChosen] = useState<StudioMedia[]>([]);
  /** The pictures uploaded since the window opened. They stand first, whatever is searched for. */
  const [fresh, setFresh] = useState<StudioMedia[]>([]);
  const [looking, startLooking] = useTransition();
  const searchBox = useRef<HTMLInputElement>(null);
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Counts the searches, so a slow answer to an earlier one is not shown over a later one. */
  const asked = useRef(0);
  /** What had keyboard focus when the window was opened without a button of its own. It gets it back. */
  const pressed = useRef<HTMLElement | null>(null);
  const one = most === undefined;
  /** How many pictures may be ticked. */
  const room = one ? 1 : most - used.length;
  const refused = useId();
  const mayStand = (picture: StudioMedia) => !onlyReal || !picture.visualization;

  useEffect(() => () => clearTimeout(wait.current), []);

  /** The ticks with one more. A single picture takes the place of the one before it; a full list stays as it is. */
  const tick = (before: StudioMedia[], picture: StudioMedia) => {
    if (one) return [picture];
    return before.length >= room || before.some((candidate) => candidate.id === picture.id) ? before : [...before, picture];
  };
  const uploads = useUploads({
    staffId,
    only: films ? undefined : "image",
    onAdded: (picture) => {
      setFresh((before) => [picture, ...before]);
      if (mayStand(picture)) setChosen((before) => tick(before, picture));
    },
  });
  const [ask, questionWindow] = useQuestion();

  const look = (text: string) => {
    asked.current += 1;
    const mine = asked.current;
    startLooking(async () => {
      try {
        const pictures = await searchMediaAction({ search: text.trim().slice(0, 100), limit: searchLimit, films, realFirst: onlyReal !== undefined });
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
    uploads.queue.clear();
    if (next) {
      setSearch("");
      setChosen([]);
      setFresh([]);
      setFound(null);
      setFailed(null);
      look("");
    } else {
      // An answer still on its way is for a window that has closed.
      asked.current += 1;
    }
  };

  /** Closes the window, after a question when something would be lost or left out with it. */
  const close = (adding?: StudioMedia[]) => {
    const go = () => {
      if (adding) onAdd(adding);
      onOpenChange(false);
    };
    const left = uploads.unfinished;
    if (left > 0) {
      const single = left === 1;
      return ask(
        {
          title: single ? "Close without adding 1 file?" : `Close without adding ${left} files?`,
          text: `${single ? "It is" : "They are"} not in the library yet. What was sent of ${single ? "it" : "them"}, and what you wrote, is thrown away.`,
          confirm: single ? "Close without it" : "Close without them",
          cancel: "Keep the window open",
          danger: true,
        },
        go,
      );
    }
    // Too late to stop, so nothing is lost. But whoever adds pictures just now may be counting on this one.
    const onItsWay = uploads.rows.filter((row) => row.phase === "adding").length;
    if (!adding || onItsWay === 0) return go();
    ask(
      {
        title: `${counted(onItsWay, "file is", "files are")} still being added to the library`,
        text: `${onItsWay === 1 ? "It" : "They"} will be in the library, but not in this ${what}.`,
        confirm: "Close the window",
        cancel: "Wait",
      },
      go,
    );
  };

  /** Searches a moment after the typing stops, not at every letter. */
  const onSearch = (text: string) => {
    setSearch(text);
    clearTimeout(wait.current);
    wait.current = setTimeout(() => look(text), 350);
  };

  const shown = [...fresh, ...(found ?? []).filter((picture) => !fresh.some((other) => other.id === picture.id))].filter((picture) => one || !used.includes(picture.id));
  const offered = shown.filter(mayStand);
  const others = shown.filter((picture) => !mayStand(picture));
  const full = !one && chosen.length >= room;
  const isChosen = (picture: StudioMedia) => chosen.some((candidate) => candidate.id === picture.id);
  /** Ticks a picture, or takes its tick away. Worked out from the ticks as they stand, so two quick presses both count. */
  const toggle = (picture: StudioMedia) =>
    setChosen((before) => (before.some((candidate) => candidate.id === picture.id) ? before.filter((candidate) => candidate.id !== picture.id) : tick(before, picture)));

  const real = `real photograph${films ? " or film" : ""}`;
  /** What stands under the search box while nothing can be chosen. */
  const nothing = () => {
    if (others.length > 0) return search.trim() ? `No ${real} matches the search.` : `The library has ${used.length > 0 ? `no other ${real}` : `no ${real} yet`}. Upload one above.`;
    if (search.trim()) return one ? "No picture of the library matches the search." : `No picture that this ${what} does not use already matches the search.`;
    return found && found.length > 0 ? `This ${what} already uses every picture of the library.` : "The library has no pictures yet.";
  };
  // The design visualizations come last, so with one of them among the answers nothing that can be chosen was left out.
  const more = found && found.length >= searchLimit && found.every(mayStand) ? " The library has more: search to find them." : "";
  const state = failed ?? (found === null ? "Looking in the library…" : offered.length > 0 ? `${countedItems(offered)}.${more}` : nothing());

  const show = () => {
    pressed.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    onOpenChange(true);
  };

  const draw = (trigger?: ReactElement) => (
    <>
      {/* The question stands beside it with a number of its own as its key, so this one needs a name to be told apart. */}
      <Dialog key={`pictures ${life}`} open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
        {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
        <DialogContent
          title={one ? "Choose a picture" : addLabel(films)}
          description={one ? "Press a picture of the library, or upload a new one." : `${films ? "Pictures and films" : "Pictures"} of the library that this ${what} does not use yet. Tick the ones to add, or upload new ones.`}
          closeLabel="Close"
          className="sm:w-[min(var(--container-text),calc(100vw-3rem))]"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            searchBox.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            // A button of its own gets the focus back by itself.
            if (trigger) return;
            event.preventDefault();
            if (focusIsLost()) pressed.current?.focus();
          }}
        >
          {/* What gets keyboard focus is scrolled clear of the buttons that stay at the bottom. */}
          <div className="flex flex-col gap-4 **:scroll-mb-24">
            <UploadArea
              uploads={uploads}
              only={films ? undefined : "image"}
              quiet
              label="Upload new"
              dropWords="or drop them anywhere in this window"
              noteOn={(picture) =>
                chosen.some((candidate) => candidate.id === picture.id)
                  ? "It is ticked below."
                  : used.includes(picture.id)
                    ? undefined
                    : `It is in the library, not ticked.${mayStand(picture) ? "" : ` ${onlyReal}`}`
              }
            />
            <Field label="Search the library" hint="Words from a picture's description or caption.">
              <Input ref={searchBox} type="search" value={search} onChange={(event) => onSearch(event.target.value)} maxLength={100} autoComplete="off" />
            </Field>
            <p role="status" aria-busy={looking || undefined} className={cn("text-(length:--text-small)", failed ? "text-error" : "text-muted")}>
              {state}
            </p>
            {failed === loginEnded ? <LoginLink className="-mt-4 text-(length:--text-small)" /> : null}

            {offered.length > 0 ? (
              <ul role="list" className={gridOf}>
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
                        <Words picture={picture} />
                        {one && used.includes(picture.id) ? <span className="text-(length:--text-small) leading-snug text-accent-strong">Used here already</span> : null}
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

            {others.length > 0 ? (
              <section aria-labelledby={refused} className="flex flex-col gap-3 border-t border-line pt-4">
                <p id={refused} className="text-(length:--text-small) text-muted">
                  {onlyReal} These are design visualizations, so they cannot be chosen. Should one be a real photograph after all, the owner can say so on its page under Photos and videos.
                </p>
                <ul role="list" className={gridOf}>
                  {others.map((picture) => (
                    <li key={picture.id} className="flex flex-col gap-2 rounded-(--radius-card) border border-line p-2 *:first:opacity-50">
                      <Words picture={picture} />
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {/* Set a little below the edge, so no sliver of a picture shows under it while the list is scrolled. */}
            <div className="sticky -bottom-3 -mx-2 -mb-2 flex flex-wrap items-center gap-3 bg-surface-raised px-2 pb-5 pt-3">
              <Button
                size="sm"
                className="min-h-11"
                aria-disabled={chosen.length === 0 || undefined}
                onClick={() => {
                  if (chosen.length > 0) close(chosen);
                }}
              >
                {one ? "Use this picture" : chosen.length === 0 ? addLabel(films) : `Add ${countedItems(chosen)}`}
              </Button>
              <Button variant="ghost" size="sm" className="min-h-11" onClick={() => close()}>
                Cancel
              </Button>
              {full ? <p className="text-(length:--text-small) text-muted">{`A ${what} may have up to ${most} ${films ? "pictures and films" : "pictures"}, so no more can be ticked.`}</p> : null}
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {questionWindow}
      {/* A file that could not be added after the window was closed is out of sight, and goes when it opens again. */}
      <LeaveGuard active={open && uploads.unfinished > 0} />
    </>
  );
  return { show, draw };
}

type MediaPickerProps = Omit<PictureWindowOptions, "most"> & {
  /** The most pictures the list may have. */
  most: number;
  /** The "Add pictures" button, for whoever needs to put keyboard focus on it. */
  buttonRef?: RefObject<HTMLButtonElement | null>;
};

const gridOf = "grid grid-cols-2 gap-3 sm:grid-cols-3";
const addLabel = (films: boolean) => (films ? "Add pictures or films" : "Add pictures");

/** "3 pictures", "1 film", or "4 pictures and films". */
function countedItems(items: Pick<StudioMedia, "kind">[]): string {
  const films = items.filter((item) => item.kind === "video").length;
  if (films === 0) return counted(items.length, "picture", "pictures");
  return films === items.length ? counted(films, "film", "films") : `${items.length} pictures and films`;
}

/** What is said of an item on its tile: what it looks like, its description and what it shows. */
function Words({ picture }: { picture: StudioMedia }) {
  return (
    <>
      <Thumb picture={picture} film={picture.kind === "video"} sizes="(min-width: 640px) 200px, 45vw" className="aspect-square w-full" />
      <span className="line-clamp-3 text-(length:--text-small) leading-snug wrap-anywhere">{picture.alt.en.trim() || "No description yet"}</span>
      <span className="type-caption text-balance">{shows(picture.kind, picture.visualization)}</span>
    </>
  );
}

/** The "Add pictures" button under a list of pictures. Do not draw it once the list is full. */
export function MediaPicker({ buttonRef, ...options }: MediaPickerProps) {
  const { draw } = usePictureWindow(options);
  return draw(
    <Button ref={buttonRef} variant="outline" size="sm" className="min-h-11 self-start">
      <ImagePlus aria-hidden="true" />
      {addLabel(options.films ?? false)}
    </Button>,
  );
}

/**
 * Chooses one picture of the library. `pick(used, onPicked)` opens the window
 * and calls `onPicked` only when a picture was chosen; `used` are the library
 * ids of the pictures that stand there already. Draw the returned window
 * anywhere in the component; closed, it takes no room.
 */
export function usePicturePicker({ staffId, what, onlyReal }: Pick<PictureWindowOptions, "staffId" | "what" | "onlyReal">): [pick: (used: string[], onPicked: (picture: StudioMedia) => void) => void, pickerWindow: ReactNode] {
  const [asked, setAsked] = useState<{ used: string[]; onPicked: (picture: StudioMedia) => void }>({ used: [], onPicked: () => {} });
  const { show, draw } = usePictureWindow({ staffId, what, onlyReal, used: asked.used, onAdd: ([picture]) => picture && asked.onPicked(picture) });
  const pick = (used: string[], onPicked: (picture: StudioMedia) => void) => {
    setAsked({ used, onPicked });
    show();
  };
  return [pick, draw()];
}
