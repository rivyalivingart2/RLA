import type { CSSProperties, ReactNode } from "react";
import type { Group, Row } from "@/features/creations/wall";
import { cn } from "@/lib/utils";

/*
 * The wall on the page: photographs in rows that fill the width, each as wide
 * as its own shape asks for. How they are divided is worked out on the server
 * (src/features/creations/wall.ts); the widths are plain CSS, so nothing moves
 * when the page opens. From 1024 px a row holds one or two groups; on a tablet
 * each group is a row; on a phone the large one has the whole width and the
 * small ones stand side by side.
 *
 * The widths grow by ten times the shape: numbers that add up to less than 1
 * would leave part of a row empty.
 */

/** Where a picture hangs, for whatever is drawn there. */
export type Place = {
  /** Its place in the list. */
  index: number;
  /** Its width divided by its height, for the `frame` of `SitePicture`. */
  shape: number;
  /** One of two that stand one above the other, beside a large one. */
  small: boolean;
  /** How wide it is drawn, for `SitePicture`. */
  sizes: string;
};

/**
 * The rows of a grid with words beside a picture, which spans all five. What
 * stands in the three in the middle is in the middle of the picture's height:
 * the first and the last share the room that is left. Once the words need more
 * than the picture there is none, and they begin level with it.
 */
export const centredRows = {
  wide: "lg:grid-rows-[minmax(0,1fr)_auto_auto_auto_minmax(0,1fr)]",
  tablet: "md:max-lg:grid-rows-[minmax(0,1fr)_auto_auto_auto_minmax(0,1fr)]",
};

/** The look of a picture's frame. It has the picture's own shape, and from a tablet up it grows a little, so that both ends of a row are level. */
export const frameClass = "relative block w-full shrink-0 aspect-(--shape) overflow-hidden rounded-(--radius-image) border border-line bg-surface md:shrink md:grow";
/** What a picture does under the cursor. The button or link around it has the class `group`. */
export const zoomClass = "transition-transform duration-700 ease-(--ease-luxury) group-hover:scale-[1.03] motion-reduce:transition-none";

/** How much of the page's width something takes, from 0 to 1: on a wide screen, on a tablet, on a phone. */
type Share = { wide: number; tablet: number; phone: number };
const sizesOf = ({ wide, tablet, phone }: Share) => `(min-width: 1280px) ${Math.ceil(wide * 76)}rem, (min-width: 1024px) ${Math.ceil(wide * 94)}vw, (min-width: 768px) ${Math.ceil(tablet * 92)}vw, ${Math.ceil(phone * 92)}vw`;

const grows = "flex-[calc(var(--shape)*10)_1_0]";

type WallGroupProps = {
  group: Group;
  /** The shapes of the whole list. */
  shapes: readonly number[];
  /** How much of the page's width the group takes. */
  share?: Pick<Share, "wide" | "tablet">;
  /** The first of the page: on a phone its pictures stand under each other. */
  first?: boolean;
  /** The places of films that are played where they hang. On a phone such a one has the whole width. */
  films?: ReadonlySet<number>;
  draw: (place: Place) => ReactNode;
  className?: string;
};

/** One to three pictures that hang together. */
function WallGroup({ group, shapes, share = { wide: 1, tablet: 1 }, first = false, films, draw, className }: WallGroupProps) {
  const { kind, from, ratio, pair } = group;
  const [a = 1, b = 1] = shapes.slice(from, from + 2);
  // Two upright photographs stand side by side on a phone too.
  const narrow = kind === "two" && !first && a < 1 && b < 1 && !films?.has(from) && !films?.has(from + 1);

  const cell = (offset: number, part: number, phone: number, style: string, small = false) => {
    const shape = shapes[from + offset];
    return (
      <div key={from + offset} className={cn("flex min-w-0 flex-col", style)} style={{ "--shape": shape } as CSSProperties}>
        {draw({ index: from + offset, shape, small, sizes: sizesOf({ wide: share.wide * part, tablet: share.tablet * part, phone }) })}
      </div>
    );
  };
  const large = (offset: number) => cell(offset, shapes[from + offset] / ratio, 1, cn("md:flex-[calc(var(--shape)*10)_1_0]", kind === "one" && ratio < 1 && "md:max-lg:max-w-[calc(var(--shape)*40rem)]"));
  const smalls = (one: number, other: number) => {
    const sum = shapes[from + one] + shapes[from + other];
    return (
      <div key="pair" className="flex gap-5 md:min-w-0 md:flex-[calc(var(--pair)*10)_1_0] md:flex-col" style={{ "--pair": pair } as CSSProperties}>
        {[one, other].map((offset) => cell(offset, pair / ratio, shapes[from + offset] / sum, cn(grows, "min-w-28 md:min-w-0 md:flex-auto"), true))}
      </div>
    );
  };

  return (
    <div className={cn("flex gap-5 md:flex-row lg:gap-6", narrow ? "flex-row" : "flex-col", className)} style={{ "--ratio": ratio } as CSSProperties}>
      {kind === "one" ? large(0) : null}
      {kind === "two" ? (narrow ? [0, 1].map((offset) => cell(offset, [a, b][offset] / ratio, [a, b][offset] / (a + b), cn(grows, "min-w-28 md:min-w-0"))) : [large(0), large(1)]) : null}
      {kind === "large-left" ? [large(0), smalls(1, 2)] : null}
      {kind === "large-right" ? [smalls(0, 1), large(2)] : null}
    </div>
  );
}

type WallRowProps = Pick<WallGroupProps, "shapes" | "films" | "draw"> & {
  row: Row;
  /** A line under the pictures of an open row, before the closing words. */
  note?: ReactNode;
  /** The closing words. Only an open row draws them: they fill the rest of it. */
  closing: ReactNode;
};

/** One row of the wall. The closing words of an open one stand beside its pictures from 1024 px, and under them below that. */
export function WallRow({ row, shapes, films, draw, note, closing }: WallRowProps) {
  const width = row.open ? besideWords(row.ratio) : 1;
  // A single upright picture would leave a third of a tablet empty, so the closing words stand beside it there too.
  const beside = row.open && row.groups.length === 1 && row.ratio < 1;
  const groups = row.groups.map((group) => (
    <WallGroup
      key={group.from}
      group={group}
      shapes={shapes}
      films={films}
      share={{ wide: (width * group.ratio) / row.ratio, tablet: beside ? 0.56 : 1 }}
      draw={draw}
      className="lg:min-w-0 lg:flex-[calc(var(--ratio)*10)_1_0]"
    />
  ));
  const line = "flex flex-col gap-7 lg:flex-row lg:gap-6";
  if (!row.open) return <div className={cn(line, "mt-7 lg:mt-8")}>{groups}</div>;
  return (
    <div
      className={cn(
        "mt-7 flex flex-col gap-7 lg:mt-8 lg:grid lg:grid-cols-[min(66%,calc(var(--row)*var(--hang)))_minmax(0,1fr)] lg:gap-14 lg:[--hang:clamp(27rem,68svh,40rem)]",
        beside && "md:max-lg:grid md:max-lg:grid-cols-[min(56%,calc(var(--row)*38rem))_minmax(0,1fr)] md:max-lg:gap-8",
      )}
      style={{ "--row": row.ratio } as CSSProperties}
    >
      <div>
        <div className={line}>{groups}</div>
        {note}
      </div>
      {closing}
    </div>
  );
}

/** How much of a wide screen pictures take when words stand beside them. */
const besideWords = (ratio: number) => Math.min(0.66, ratio * 0.53);

type WordsBesideProps = {
  /** The pictures: one group, which stands at the right. */
  group: Group;
  shapes: readonly number[];
  draw: (place: Place) => ReactNode;
  /** The heading and what belongs to it. */
  words: ReactNode;
  /** What follows the words, such as a button. On a phone it stands under the pictures. */
  foot?: ReactNode;
  /** How high the pictures hang: `gallery` on the page of the finished pieces, `section` as one section among others. */
  height?: "gallery" | "section";
};

const heights = {
  gallery: "lg:[--hang:clamp(27rem,68svh,40rem)] md:max-lg:[--hang:38rem] md:max-lg:[--most:56%]",
  section: "lg:[--hang:clamp(24rem,62svh,35rem)] md:max-lg:[--hang:34rem] md:max-lg:[--most:50%]",
};

/**
 * Words at the left and the first pictures at the right. The words and what
 * follows them stand together in the middle of the pictures' height, so no
 * empty column is left between them. On a tablet side by side only where the
 * pictures are upright; else, and on a phone, under each other.
 */
export function WordsBeside({ group, shapes, draw, words, foot, height = "gallery" }: WordsBesideProps) {
  const upright = group.ratio <= 1;
  return (
    <div
      className={cn(
        "flex flex-col gap-7 lg:grid lg:grid-cols-[minmax(0,1fr)_min(66%,calc(var(--ratio)*var(--hang)))] lg:gap-x-14 lg:gap-y-0",
        upright && "md:max-lg:grid md:max-lg:grid-cols-[minmax(0,1fr)_min(var(--most),calc(var(--ratio)*var(--hang)))] md:max-lg:gap-x-8 md:max-lg:gap-y-0",
        centredRows.wide,
        upright && centredRows.tablet,
        heights[height],
      )}
      style={{ "--ratio": group.ratio } as CSSProperties}
    >
      <div className={cn("@container reveal lg:row-start-2", upright && "md:row-start-2")}>{words}</div>
      <WallGroup
        group={group}
        shapes={shapes}
        share={{ wide: besideWords(group.ratio), tablet: upright ? Math.min(0.56, group.ratio * 0.86) : 1 }}
        first
        draw={draw}
        className={cn("reveal lg:col-start-2 lg:row-[1/-1] lg:self-start", upright && "md:col-start-2 md:row-[1/-1] md:self-start")}
      />
      {foot ? <div className={cn("lg:col-start-1 lg:row-start-3 lg:mt-6", upright && "md:col-start-1 md:row-start-3 md:mt-6")}>{foot}</div> : null}
    </div>
  );
}
