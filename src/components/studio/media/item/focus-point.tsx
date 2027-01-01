"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { FillPicture } from "@/components/studio/fill-picture";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { middle, type Point } from "./item-doc";

export type Picture = { src: string; srcSet?: string; width: number | null; height: number | null };

const percent = (share: number) => Math.round(Math.min(Math.max(share, 0), 1) * 100);
const within = (value: number) => Math.min(Math.max(value, 0), 100);

/** How far each arrow key moves the point. */
const arrows: Record<string, Point> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };

type FocusPointProps = {
  picture: Picture;
  /** What the picture shows, in English. */
  alt: string;
  /** The line under the heading that says what to do. */
  hint: string;
  point: Point;
  onChange: (point: Point) => void;
};

/**
 * The whole picture with a ring on the point that stays in view when the
 * website cuts the picture to fit, and small pictures of the result.
 *
 * There are three ways to set the point: press the picture, or drag the ring;
 * the arrow keys on the ring; the two number fields. A finger that moves on the
 * picture scrolls the page, as anywhere else: only the ring is dragged by touch.
 */
export function FocusPoint({ picture, alt, hint, point, onChange }: FocusPointProps) {
  const heading = useId();
  const keys = useId();
  const surface = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLButtonElement>(null);
  /** What a held press is doing: how far the ring's middle is from the pointer, and where the press began. */
  const held = useRef<{ dx: number; dy: number; x: number; y: number; moved: boolean } | null>(null);
  /** True after a drag, until the click that ends it: the ring stays where it was let go. */
  const dragged = useRef(false);

  /** The position in words, for screen readers: said once, when the point has stood still for a moment. */
  const [said, setSaid] = useState("");
  const pause = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(pause.current), []);

  const move = (to: Point) => {
    if (to.x === point.x && to.y === point.y) return;
    onChange(to);
    clearTimeout(pause.current);
    pause.current = setTimeout(() => setSaid(`${to.x}% from the left, ${to.y}% from the top.`), 700);
  };
  const moveTo = (x: number, y: number) => {
    const box = surface.current?.getBoundingClientRect();
    if (box && box.width > 0 && box.height > 0) move({ x: percent((x - box.left) / box.width), y: percent((y - box.top) / box.height) });
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    dragged.current = false;
    if (event.button !== 0 || !event.isPrimary) return;
    const grabbed = ring.current?.contains(event.target as Node) ? ring.current.getBoundingClientRect() : undefined;
    // A finger on the picture may be about to scroll the page. If it was a press, a click follows.
    if (event.pointerType === "touch" && !grabbed) return;
    held.current = {
      dx: grabbed ? grabbed.left + grabbed.width / 2 - event.clientX : 0,
      dy: grabbed ? grabbed.top + grabbed.height / 2 - event.clientY : 0,
      x: event.clientX,
      y: event.clientY,
      moved: false,
    };
    (grabbed ? ring : surface).current?.setPointerCapture(event.pointerId);
    if (!grabbed) moveTo(event.clientX, event.clientY);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const now = held.current;
    if (!now || !event.isPrimary) return;
    now.moved ||= Math.hypot(event.clientX - now.x, event.clientY - now.y) > 3;
    if (now.moved) moveTo(event.clientX + now.dx, event.clientY + now.dy);
  };
  const letGo = () => {
    dragged.current = held.current?.moved ?? false;
    held.current = null;
  };
  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    // Enter or Space on the ring is a click as well, but at no place on the picture.
    if (event.detail !== 0 && !dragged.current) moveTo(event.clientX, event.clientY);
    dragged.current = false;
    // So that the arrow keys can take over from here. A finger has none.
    if ((event.nativeEvent as globalThis.PointerEvent).pointerType !== "touch") ring.current?.focus({ preventScroll: true });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const arrow = arrows[event.key];
    if (!arrow || event.ctrlKey || event.metaKey || event.altKey) return;
    // The page would scroll.
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    move({ x: within(point.x + arrow.x * step), y: within(point.y + arrow.y * step) });
  };

  const frame = frameOf(picture);
  const centred = point.x === middle.x && point.y === middle.y;

  return (
    <section aria-labelledby={heading}>
      <h2 id={heading} className="type-studio-heading">
        What must stay in view
      </h2>
      <p className="type-caption mt-1 max-w-(--container-text)">{hint}</p>

      {/* The ring reaches past the edge of the picture. This frame takes in the page's side margin and cuts there, so the page never scrolls sideways. */}
      <div className="-mx-4 mt-4 overflow-x-clip px-4">
        <div
          ref={surface}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={letGo}
          onPointerCancel={letGo}
          onClick={onClick}
          style={frame.style}
          className={`relative cursor-crosshair touch-manipulation select-none [&>img]:pointer-events-none ${frame.className}`}
        >
          <WholePicture picture={picture} alt={alt} />
          <button
            ref={ring}
            type="button"
            aria-label="Point that stays in view"
            aria-describedby={keys}
            onKeyDown={onKeyDown}
            style={{ left: `${point.x}%`, top: `${point.y}%` }}
            className="absolute grid size-11 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none place-items-center rounded-full ring-background focus-visible:outline-offset-0 focus-visible:ring-4 active:cursor-grabbing"
          >
            {/* A light line between two dark ones, so that it shows on any picture. */}
            <span aria-hidden="true" className="grid size-7 place-items-center rounded-full border-2 border-foreground ring-2 inset-ring-2 ring-background/80 inset-ring-background/80">
              <span className="size-1 rounded-full bg-foreground ring-1 ring-background/80" />
            </span>
          </button>
        </div>
      </div>

      <p id={keys} className="type-caption mt-3 pointer-coarse:sr-only">
        The arrow keys move the ring as well: 1% at a time, or 10% with Shift.
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <PercentField label="From the left (%)" value={point.x} onChange={(x) => move({ ...point, x })} />
        <PercentField label="From the top (%)" value={point.y} onChange={(y) => move({ ...point, y })} />
        <Button variant="outline" aria-disabled={centred || undefined} onClick={centred ? undefined : () => move(middle)}>
          Put it back in the middle
        </Button>
      </div>
      <p role="status" className="sr-only">
        {said}
      </p>

      <Crops picture={picture} point={point} />
    </section>
  );
}

/** The size of an upload is known, so its place is kept while it loads. */
const sizeOf = ({ width, height }: Picture) => (width && height ? { width, height } : undefined);

/** The frame around a whole picture: as large as the picture is, as the page is wide, and as the screen lets it be high. */
export function frameOf(picture: Picture): { className: string; style?: CSSProperties } {
  const known = sizeOf(picture);
  const most = "[--most:60svh] md:[--most:70svh]";
  if (!known) return { className: `w-fit ${most}` };
  return { className: `w-[min(100%,var(--own),calc(var(--most)*var(--ratio)))] ${most}`, style: { "--own": `${known.width}px`, "--ratio": known.width / known.height } as CSSProperties };
}

/** A picture in its own shape, with nothing cut. Put it in the frame of `frameOf`. */
export function WholePicture({ picture, alt }: { picture: Picture; alt: string }) {
  const known = sizeOf(picture);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the whole picture in its own shape, which is not known for the site's own files
    <img
      sizes="(min-width: 1280px) 50rem, 100vw"
      srcSet={picture.srcSet}
      src={picture.src}
      alt={alt}
      width={known?.width}
      height={known?.height}
      className={`block rounded-(--radius-image) bg-surface ${known ? "h-auto w-full" : "h-auto max-h-(--most) min-h-11 w-auto max-w-full"}`}
    />
  );
}

/** A whole number from 0 to 100. What is typed stays as typed until the field is left; a larger number counts as 100, and an emptied field changes nothing. */
function PercentField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <Field label={label} className="w-32">
      <Input
        inputMode="numeric"
        autoComplete="off"
        value={typed ?? String(value)}
        onChange={(event) => {
          const digits = event.target.value.match(/\d{1,3}/)?.[0] ?? "";
          setTyped(digits);
          if (digits) onChange(within(Number(digits)));
        }}
        onKeyDown={(event) => {
          // Enter saves the page. The field then shows the number that is saved.
          if (event.key === "Enter") setTyped(null);
        }}
        onBlur={() => setTyped(null)}
      />
    </Field>
  );
}

/** The shapes the website cuts pictures to. Change one here when its frame changes there. */
const frames = [
  // ProductCard, the product page on a phone, quick view and the order form.
  { name: "Shop card", shape: "aspect-[4/5]" },
  // The picture of a collection on the home page.
  { name: "Home page", shape: "aspect-[4/3]" },
  // The top of the home page on a wide screen, and the picture of a piece in a room.
  { name: "Wide screen", shape: "aspect-video" },
  // The top of the home page on a phone.
  { name: "Phone, full height", shape: "aspect-[1/2]" },
] as const;

/** The picture as the website cuts it, in each of its shapes. They follow the point while it moves. */
export function Crops({ picture: { src, srcSet }, point, level: Heading = "h3" }: { picture: Picture; point: Point; /** The level of its heading. */ level?: "h2" | "h3" }) {
  const heading = useId();
  return (
    <div className="mt-6">
      <Heading id={heading} className="type-studio-heading">
        How the website cuts it
      </Heading>
      <ul role="list" aria-labelledby={heading} className="mt-2 flex flex-wrap items-start gap-x-4 gap-y-3">
        {frames.map(({ name, shape }) => (
          <li key={name} className="flex w-min flex-col items-start">
            <div className={`relative h-20 overflow-hidden rounded-(--radius-image) border border-line bg-surface md:h-28 ${shape}`}>
              {/* One size for all four, so the browser fetches one small file. */}
              <FillPicture src={src} srcSet={srcSet} focalX={point.x} focalY={point.y} sizes="200px" />
            </div>
            <p className="type-caption mt-1 min-w-20">{name}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
