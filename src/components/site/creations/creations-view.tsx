import Link from "next/link";
import { LargeViewButton, LargeViews } from "@/components/site/large-view";
import { PictureMark, SitePicture } from "@/components/site/picture";
import type { CreationSummary } from "@/features/creations/types";
import { shapeOf, wallOf } from "@/features/creations/wall";
import { format, type Dictionary } from "@/i18n/dictionaries";
import { cn } from "@/lib/utils";
import { ClosingInRow, ClosingUnder, OrderCall } from "./closing";
import { nameClass } from "./piece";
import { RowsInParts } from "./rows-in-parts";
import { frameClass, WallRow, WordsBeside, zoomClass, type Place } from "./wall";

type CreationsViewProps = {
  /** The finished pieces in their order, at least one. */
  creations: CreationSummary[];
  /** The site's fixed text in the page's language. */
  t: Dictionary;
  /** Adds the language to an address of the public site: href("/shop") gives "/en/shop". */
  href: (path: string) => string;
};

/** How many pieces a long wall shows at first, and how many each press of the button adds. */
const parts = { first: 48, step: 24 };

/**
 * The gallery of finished pieces: one wall of photographs, each in its own
 * shape, with the heading and the closing words hung in the same rows. A
 * picture opens the large view; its name leads to the page of the piece.
 */
export function CreationsView({ creations, t, href }: CreationsViewProps) {
  const shapes = creations.map(({ cover }) => shapeOf(cover));
  const wall = wallOf(shapes);
  if (!wall) return null;
  const texts = t.creations;
  // A film cannot be played in the large view, so its picture leads to the page of the piece.
  const photographs = creations.filter(({ cover }) => !cover.film);

  const draw = ({ index, shape, small, sizes }: Place) => {
    const { slug, title, cover } = creations[index];
    const page = href(`/creations/${slug}`);
    const picture = <SitePicture picture={cover.picture} alt={cover.alt} sizes={sizes} frame={shape} priority={index === 0} className={zoomClass} />;
    return (
      <article className="group flex grow flex-col">
        {cover.film ? (
          <Link href={page} tabIndex={-1} aria-hidden="true" className={frameClass}>
            {picture}
            <PictureMark>{texts.film}</PictureMark>
          </Link>
        ) : (
          <LargeViewButton place={photographs.indexOf(creations[index])} label={format(texts.larger, { name: title })} className={frameClass}>
            {picture}
          </LargeViewButton>
        )}
        {/* The space above and below belongs to the link, for a finger. */}
        <h2 className="-mb-3 wrap-break-word">
          <Link href={page} className="block py-3">
            <span className={nameClass(small)}>{title}</span>
            {cover.film ? <span className="sr-only">{texts.film}</span> : null}
          </Link>
        </h2>
      </article>
    );
  };

  const call = <OrderCall t={t} href={href} />;
  const under = <ClosingUnder t={t}>{call}</ClosingUnder>;
  const few = wall.rows.length === 0;
  const rows = wall.rows.map((row) => <WallRow key={row.groups[0].from} row={row} shapes={shapes} draw={draw} closing={<ClosingInRow t={t}>{call}</ClosingInRow>} />);
  const end = few || wall.rows.some((row) => row.open) ? null : under;

  return (
    <div className="section">
      <div className="wrap">
        <LargeViews
          pictures={photographs.map(({ slug, title, cover }) => ({ picture: cover.picture, alt: cover.alt, title, link: { href: href(`/creations/${slug}`), label: texts.see } }))}
          labels={{ previous: t.common.previous, next: t.common.next, close: t.common.close }}
        >
          <WordsBeside
            group={wall.first}
            shapes={shapes}
            draw={draw}
            words={
              <>
                <h1 className="max-w-[12ch] @min-[36rem]:text-(length:--text-display)">
                  {texts.lead} <span className="accent-words whitespace-nowrap">{texts.accent}</span>
                </h1>
                <p className={cn("type-lead max-w-md pt-4 text-muted", !few && "lg:mt-auto", !few && wall.first.ratio <= 1 && "md:mt-auto")}>{texts.intro}</p>
              </>
            }
            foot={few ? call : undefined}
          />
          {creations.length > parts.first ? (
            <RowsInParts rows={wall.rows.map((row, index) => ({ row: rows[index], pieces: row.groups.reduce((sum, group) => sum + group.count, 0) }))} first={parts.first - wall.first.count} step={parts.step} label={texts.showMore} closing={{ meanwhile: under, end }} />
          ) : (
            <>
              {rows}
              {end}
            </>
          )}
        </LargeViews>
      </div>
    </div>
  );
}
