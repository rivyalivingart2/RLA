"use client";

import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { buttonVariants } from "@/components/ui/button";
import type { DrawnPicture } from "@/features/media/address";
import { SitePicture } from "./picture";

/** A picture of the large view, with what is said about it. */
export type LargePicture = {
  picture: Pick<DrawnPicture, "src"> & Partial<DrawnPicture>;
  alt: string;
  /** The heading of the window, such as the name of the piece. */
  title: string;
  /** A line under the heading, such as "Picture 2 of 5". */
  text?: string;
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
  labels: { previous: string; next: string; close: string };
};

/** How far a finger must move sideways to turn to another picture, in pixels. */
const swipe = 48;

/**
 * Pictures as large as the screen allows, one at a time, with arrows, the
 * arrow keys and a swipe to move through them. It never moves by itself. Used
 * by a product's gallery and by the finished pieces.
 */
export function LargeView({ pictures, open, onOpen, opener, labels }: LargeViewProps) {
  const [moved, setMoved] = useState(false);
  const from = useRef<{ x: number; y: number } | null>(null);
  const current = open === null ? undefined : pictures[open];

  const step = (by: number) => {
    if (open === null || pictures.length < 2) return;
    setMoved(true);
    onOpen((open + by + pictures.length) % pictures.length);
  };
  const close = () => {
    setMoved(false);
    onOpen(null);
  };

  const touchStart = (event: TouchEvent) => {
    // A second finger enlarges the page, and on an enlarged page one finger moves about in it.
    const enlarged = (window.visualViewport?.scale ?? 1) > 1.01;
    from.current = event.touches.length === 1 && !enlarged ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
  };
  const touchEnd = (event: TouchEvent) => {
    const start = from.current;
    from.current = null;
    if (!start || event.touches.length > 0) return;
    const [x, y] = [event.changedTouches[0].clientX - start.x, event.changedTouches[0].clientY - start.y];
    if (Math.abs(x) >= swipe && Math.abs(x) > Math.abs(y)) step(x < 0 ? 1 : -1);
  };

  return (
    <Dialog open={current !== undefined} onOpenChange={(next) => (next ? null : close())}>
      {current ? (
        <DialogContent
          title={current.title}
          description={current.text}
          closeLabel={labels.close}
          className="sm:w-[min(72rem,calc(100vw-3rem))]"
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
          {/* The window is at most 90% of the screen high. What is above and below the picture takes up to 16rem of that, so the arrows stay in view. */}
          <div className="relative h-[clamp(14rem,90dvh-16rem,48rem)] touch-pan-y touch-pinch-zoom" onTouchStart={touchStart} onTouchEnd={touchEnd} onTouchCancel={() => (from.current = null)}>
            <SitePicture picture={current.picture} alt={current.alt} sizes="(min-width: 640px) 70rem, 100vw" whole />
          </div>
          {pictures.length > 1 || current.link ? (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              {pictures.length > 1 ? (
                <>
                  <button type="button" onClick={() => step(-1)} aria-label={labels.previous} className={arrow}>
                    <ChevronLeft className="size-5" aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => step(1)} aria-label={labels.next} className={arrow}>
                    <ChevronRight className="size-5" aria-hidden="true" />
                  </button>
                </>
              ) : null}
              {current.link ? (
                <Link href={current.link.href} className={buttonVariants({ variant: "outline" })}>
                  {current.link.label} <ArrowRight className="nudge" aria-hidden="true" />
                </Link>
              ) : null}
            </div>
          ) : null}
          {current.caption ? <p className="type-caption mx-auto mt-4 max-w-(--container-text) text-center">{current.caption}</p> : null}
          {/* Which picture it is now, for a screen reader: the heading changes without being read out. */}
          <p aria-live="polite" className="sr-only">
            {moved ? [current.title, current.text, current.alt].flatMap((part) => part?.replace(/\.$/, "") || []).join(". ") : ""}
          </p>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

const arrow =
  "grid size-12 place-items-center rounded-full border border-line-strong text-foreground transition-colors duration-(--duration-micro) hover:border-gold hover:text-accent-strong";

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
