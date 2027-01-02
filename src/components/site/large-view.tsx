"use client";

import { ArrowRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode, type TouchEvent } from "react";
import { Dialog, DialogClose, DialogDescription, DialogScreen, DialogTitle } from "@/components/ui/dialog";
import { usePageLeft } from "@/components/use-page-left";
import type { DrawnPicture } from "@/features/media/address";
import { cn } from "@/lib/utils";
import { SitePicture } from "./picture";

/** A picture of the large view, with what is said about it. */
export type LargePicture = {
  /** With its own size in pixels where that is known: it is never drawn larger than that. */
  picture: Pick<DrawnPicture, "src"> & Partial<DrawnPicture>;
  alt: string;
  /** What stands above it, such as the name of the piece. */
  title: string;
  /** What is written about the picture, under it. */
  caption?: string;
  /** Where the picture belongs, such as the page of its piece. */
  link?: { href: string; label: string };
};

type LargeViewProps = {
  pictures: LargePicture[];
  /** The place of the picture that is open, or null. */
  open: number | null;
  onOpen: (place: number | null) => void;
  /** What was pressed to open it: the keyboard returns there when it closes. */
  opener?: HTMLElement | null;
  /** `place` is "{number} of {total}". */
  labels: { previous: string; next: string; close: string; place: string };
};

/** How far a finger must move sideways to turn to another picture, in pixels. */
const swipe = 48;

/** No upload has a wider copy, so a picture whose size is not known is not drawn larger either. */
const widest = 1600;

/** True while two fingers have enlarged the page. One finger then moves about in it. */
const isEnlarged = () => (window.visualViewport?.scale ?? 1) > 1.01;

/**
 * Pictures over the whole screen, one at a time, each as large as its own
 * shape allows, with arrows, the arrow keys and a swipe to move through them.
 * The lines above and below are as high for every picture, so nothing moves
 * from one to the next. It never moves by itself. Used by a product's gallery
 * and by the finished pieces.
 */
export function LargeView({ pictures, open, onOpen, opener, labels }: LargeViewProps) {
  const [moved, setMoved] = useState(false);
  // Changes when the page is left, so that no window stands there when the visitor comes back.
  const [life, setLife] = useState(0);
  const from = useRef<{ x: number; y: number } | null>(null);
  const current = open === null ? undefined : pictures[open];
  const many = pictures.length > 1;

  const step = (by: number) => {
    if (open === null || !many) return;
    setMoved(true);
    onOpen((open + by + pictures.length) % pictures.length);
  };
  const close = () => {
    setMoved(false);
    onOpen(null);
  };
  usePageLeft(() => {
    close();
    setLife((before) => before + 1);
  });

  const touchStart = (event: TouchEvent) => {
    from.current = event.touches.length === 1 && !isEnlarged() ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
  };
  // The window refuses the moves of a finger, so that the page behind it stays where it is. On an enlarged page they are for looking about in the picture.
  const touchMove = (event: TouchEvent) => {
    if (isEnlarged()) event.nativeEvent.stopPropagation();
  };
  const touchEnd = (event: TouchEvent) => {
    const start = from.current;
    from.current = null;
    if (!start || event.touches.length > 0) return;
    const [x, y] = [event.changedTouches[0].clientX - start.x, event.changedTouches[0].clientY - start.y];
    if (Math.abs(x) >= swipe && Math.abs(x) > Math.abs(y)) step(x < 0 ? 1 : -1);
  };

  const place = open !== null && many ? labels.place.replace("{number}", String(open + 1)).replace("{total}", String(pictures.length)) : undefined;
  const captions = [...new Set(pictures.flatMap(({ caption }) => caption || []))];

  return (
    <Dialog key={life} open={current !== undefined} onOpenChange={(next) => (next ? null : close())}>
      {current ? (
        <DialogScreen
          className="grid grid-cols-[minmax(3rem,1fr)_auto_minmax(3rem,1fr)] grid-rows-[auto_minmax(0,1fr)_auto_auto] gap-x-3"
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") step(-1);
            if (event.key === "ArrowRight") step(1);
          }}
          onCloseAutoFocus={(event) => {
            if (!opener) return;
            event.preventDefault();
            opener.focus();
          }}
        >
          <div className="col-span-full flex h-14 items-center gap-4 pl-(--gutter) pr-2">
            <DialogTitle className="line-clamp-2 min-w-0 text-(length:--text-lead) leading-[1.3] wrap-anywhere">{current.title}</DialogTitle>
            {/* Said with the title by the line after it. */}
            {place ? (
              <span aria-hidden="true" className="type-caption shrink-0 tabular-nums">
                {place}
              </span>
            ) : null}
            <DialogDescription className="sr-only">{sentences(place, current.caption)}</DialogDescription>
            <DialogClose aria-label={labels.close} className="ml-auto grid size-12 shrink-0 place-items-center rounded-(--radius-button) text-muted -outline-offset-4 transition-colors duration-(--duration-micro) hover:text-accent-strong">
              <X className="size-5" aria-hidden="true" />
            </DialogClose>
          </div>

          <div
            className="col-span-full row-start-2 grid touch-manipulation place-items-center overflow-hidden [container-type:size]"
            onClick={(event) => (isBeside(event) && !isEnlarged() ? close() : null)}
            onTouchStart={touchStart}
            onTouchMove={touchMove}
            onTouchEnd={touchEnd}
            onTouchCancel={() => (from.current = null)}
          >
            <LargestPicture key={current.picture.src} {...current} />
          </div>

          {many ? (
            <>
              <button type="button" onClick={() => step(-1)} aria-label={labels.previous} className={cn(arrow, "col-start-1 ml-3 max-md:portrait:ml-0 max-md:portrait:justify-self-end")}>
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => step(1)} aria-label={labels.next} className={cn(arrow, "col-start-3 mr-3 justify-self-end max-md:portrait:mr-0 max-md:portrait:justify-self-start")}>
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </>
          ) : null}

          {/* Every caption lies in the same place, all but one unseen: the longest decides the height, so the picture keeps its room. */}
          {captions.length > 0 ? (
            <div className="col-span-full row-start-3 grid min-h-14 place-items-center px-(--gutter) py-3 max-md:portrait:min-h-0">
              {captions.map((caption) => (
                <p key={caption} className={cn("type-caption max-w-(--container-text) text-center wrap-anywhere [grid-area:1/1]", caption !== current.caption && "invisible")}>
                  {caption}
                </p>
              ))}
            </div>
          ) : null}
          {current.link ? (
            <Link href={current.link.href} className="type-nav col-start-2 row-start-4 inline-flex min-h-14 items-center gap-3 text-center -outline-offset-4 transition-colors duration-(--duration-micro) hover:text-accent-strong max-md:portrait:py-4">
              <span className="link-underline">{current.link.label}</span> <ArrowRight className="nudge size-4 shrink-0" aria-hidden="true" />
            </Link>
          ) : null}

          {/* Which picture it is now, for a screen reader: the heading changes without being read out. */}
          <p aria-live="polite" className="sr-only">
            {moved ? sentences(current.title, place, current.alt, current.caption) : ""}
          </p>
        </DialogScreen>
      ) : null}
    </Dialog>
  );
}

/** What there is of these, as sentences one after the other. */
const sentences = (...parts: (string | undefined)[]) => parts.flatMap((part) => part?.trim().replace(/\.$/, "") || []).join(". ");

/** A picture as large as the place around it allows, in its own shape, and never larger than it is. Without a known size it stands in the middle of a place that fits every shape. */
function LargestPicture({ picture, alt }: Pick<LargePicture, "picture" | "alt">) {
  const { width, height } = picture;
  const shape = width && height ? width / height : undefined;
  const size: CSSProperties = shape ? { width: `min(100cqw, ${shape * 100}cqh, ${width}px)`, aspectRatio: shape } : { width: `min(100cqw, ${widest}px)`, height: `min(100cqh, ${widest}px)` };
  return (
    <div className={cn("relative", shape && "bg-surface")} style={size}>
      <SitePicture picture={picture} alt={alt} sizes={shape ? `min(100vw, ${Math.ceil(shape * 100)}vh)` : "100vw"} whole />
    </div>
  );
}

/** True for a press on the ground beside the picture, which closes the view as a press outside any window does. */
function isBeside({ target, currentTarget, clientX, clientY }: MouseEvent<HTMLElement>): boolean {
  const drawn = currentTarget.querySelector("img");
  if (!drawn?.naturalWidth) return target === currentTarget;
  // Its frame can be larger than the picture itself.
  const { left, top, width, height } = drawn.getBoundingClientRect();
  const scale = Math.min(width / drawn.naturalWidth, height / drawn.naturalHeight);
  const away = (press: number, middle: number, side: number) => Math.abs(press - middle) > (side * scale) / 2;
  return away(clientX, left + width / 2, drawn.naturalWidth) || away(clientY, top + height / 2, drawn.naturalHeight);
}

/* At the two sides, over the picture. On a phone held upright they stand under it, where a thumb reaches them. */
const arrow = [
  "row-start-2 z-(--z-raised) grid size-12 place-items-center self-center rounded-full border border-line-strong bg-scrim text-foreground backdrop-blur-sm",
  "transition-colors duration-(--duration-micro) hover:border-gold hover:text-accent-strong max-md:portrait:row-start-4 max-md:portrait:my-4",
].join(" ");

const OpenPicture = createContext<(place: number, opener: HTMLElement) => void>(() => {});

/** Puts a large view behind a part of a page. Each `LargeViewButton` inside it opens one of the pictures. */
export function LargeViews({ pictures, labels, children }: Pick<LargeViewProps, "pictures" | "labels"> & { children: ReactNode }) {
  const [open, setOpen] = useState<number | null>(null);
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  return (
    <OpenPicture
      value={(place, pressed) => {
        setOpener(pressed);
        setOpen(place);
      }}
    >
      {children}
      <LargeView pictures={pictures} open={open} onOpen={setOpen} opener={opener} labels={labels} />
    </OpenPicture>
  );
}

/** A picture that opens the large view. `place` is its place among the pictures of the `LargeViews` around it. */
export function LargeViewButton({ place, label, className, children }: { place: number; label: string; className?: string; children: ReactNode }) {
  const open = useContext(OpenPicture);
  return (
    <button type="button" aria-label={label} onClick={(event) => open(place, event.currentTarget)} className={className}>
      {children}
    </button>
  );
}
