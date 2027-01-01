import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { isLongTitle } from "@/components/site/article-view";
import { Film } from "@/components/site/film";
import { LargeViewButton, LargeViews } from "@/components/site/large-view";
import { PictureMark, SitePicture } from "@/components/site/picture";
import { buttonVariants } from "@/components/ui/button";
import { pictureIn, type Creation, type CreationSummary } from "@/features/creations/types";
import { rowsOf, shapeOf } from "@/features/creations/wall";
import type { Locale } from "@/i18n/config";
import { format, type Dictionary } from "@/i18n/dictionaries";
import { pick } from "@/i18n/localized";
import { cn } from "@/lib/utils";
import { AskForOne, ClosingInRow, ClosingUnder } from "./closing";
import { PiecesBesideWords } from "./piece";
import { frameClass, WallRow, zoomClass } from "./wall";

type CreationViewProps = {
  creation: Creation;
  locale: Locale;
  /** The site's fixed text in the page's language. */
  t: Dictionary;
  /** Adds the language to an address of the public site: href("/shop") gives "/en/shop". */
  href: (path: string) => string;
  /** The chat link behind "Ask for something like this". Left out when the shop has no WhatsApp number. */
  whatsapp?: string;
  /** Other finished pieces, for the end of the page. See `otherCreations`. */
  others?: CreationSummary[];
};

/** Up to three other finished pieces, the first ones of the website's order. */
export const otherCreations = (slug: string, creations: CreationSummary[]): CreationSummary[] => creations.filter((creation) => creation.slug !== slug).slice(0, 3);

/** "March 2026", in the page's language. The day itself is for staff only. */
const monthOf = (day: string, locale: Locale) => new Intl.DateTimeFormat(`${locale}-IN`, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(day));

/** From this shape on, the first picture goes across the page and the words stand under it. */
const acrossFrom = 1.6;

/** From this many characters on, a story would go on far below the picture in the narrow place beside it. It then stands under the picture. */
const longStory = 500;

/** Where the parts stand beside the first picture. An upright one has the words beside it on a tablet too. */
const places = {
  upright: {
    grid: "md:grid-cols-[minmax(0,1fr)_min(56%,calc(var(--shape)*44rem))] md:grid-rows-[auto_auto_1fr] md:gap-x-8 lg:grid-cols-[minmax(0,1fr)_min(66%,calc(var(--shape)*clamp(28rem,78svh,46rem)))] lg:gap-x-14",
    words: "md:col-start-1 md:row-start-1",
    picture: "md:col-start-2 md:row-span-3 md:row-start-1 md:self-start",
    story: "md:col-start-1 md:row-start-2",
    buttons: "md:col-start-1 md:row-start-3 md:self-end",
  },
  beside: {
    grid: "lg:grid-cols-[minmax(0,1fr)_min(66%,calc(var(--shape)*clamp(28rem,78svh,46rem)))] lg:grid-rows-[auto_auto_1fr] lg:gap-x-14",
    words: "lg:col-start-1 lg:row-start-1",
    picture: "lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:self-start",
    story: "lg:col-start-1 lg:row-start-2",
    buttons: "lg:col-start-1 lg:row-start-3 lg:self-end",
  },
  /** As `upright`, with a long story: on a tablet it goes across under both. */
  uprightLong: {
    grid: "md:grid-cols-[minmax(0,1fr)_min(56%,calc(var(--shape)*44rem))] md:gap-x-8 lg:grid-cols-[minmax(0,1fr)_min(66%,calc(var(--shape)*clamp(28rem,78svh,46rem)))] lg:grid-rows-[auto_auto_1fr] lg:gap-x-14",
    words: "md:col-start-1 md:row-start-1",
    picture: "md:col-start-2 md:row-start-1 md:self-start lg:row-span-3",
    story: "md:max-lg:col-span-2 lg:col-start-1 lg:row-start-2",
    buttons: "md:max-lg:col-span-2 lg:col-start-1 lg:row-start-3 lg:self-end",
  },
  /** As `beside`, with a long story: it stands under the picture, and the buttons at its left. */
  besideLong: {
    grid: "lg:grid-cols-[minmax(0,1fr)_min(66%,calc(var(--shape)*clamp(28rem,78svh,46rem)))] lg:gap-x-14",
    words: "lg:col-start-1 lg:row-start-1",
    picture: "lg:col-start-2 lg:row-start-1 lg:self-start",
    story: "lg:col-start-2 lg:row-start-2",
    buttons: "lg:col-start-1 lg:row-start-2",
  },
  across: {
    grid: "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-16",
    words: "lg:col-start-1 lg:row-start-2",
    picture: "lg:col-span-2 lg:row-start-1",
    story: "lg:col-start-2 lg:row-span-2 lg:row-start-2",
    buttons: "lg:col-start-1 lg:row-start-3",
  },
} as const;

/**
 * One finished piece: its name, its first picture in its own shape, its story,
 * and its other pictures as a wall. Everything it shows comes in as props, so
 * the public page and the Studio preview draw a piece with the same component
 * and cannot drift apart. Nothing in them says where the piece comes from or
 * who allowed it to be shown: that is for staff.
 */
export function CreationView({ creation, locale, t, href, whatsapp, others = [] }: CreationViewProps) {
  const texts = t.creations;
  const title = pick(creation.title, locale);
  const story = pick(creation.story, locale);
  const pictures = creation.pictures.map((item) => ({ ...pictureIn(item, locale), visualization: item.visualization }));
  const [first, ...rest] = pictures;
  const shape = first ? shapeOf(first) : 1;
  const long = story.length > longStory;
  const place = !first || shape >= acrossFrom ? places.across : shape < 1 ? (long ? places.uprightLong : places.upright) : long ? places.besideLong : places.beside;
  // The name has the space to itself: it may be large.
  const large = !story && place !== places.across && title.length <= 40;
  // Beside a wide picture the words have about a third of the page: a longer name is set smaller there.
  const narrow = place === places.beside || place === places.besideLong;

  const photographs = pictures.filter((item) => !item.film);
  const films = pictures.length - photographs.length;
  const kindOfPictures = photographs.length === 0 ? texts.filmOnly : films > 0 ? texts.photographsAndFilm : photographs.length === 1 ? texts.onePhotograph : texts.photographs;

  /** A photograph that opens the large view, or a film with its play button. */
  const draw = (item: (typeof pictures)[number], itemShape: number, sizes: string, className: string) =>
    item.film ? (
      <Film src={item.film.src} still={item.picture} description={item.alt} described={!item.caption} labels={t.film} sizes={sizes} frame={itemShape} priority={item === first} className={className} />
    ) : item.picture ? (
      <LargeViewButton place={photographs.indexOf(item)} label={format(texts.larger, { name: item.alt })} className={cn("group", className)}>
        <SitePicture picture={item.picture} alt={item.alt} sizes={sizes} frame={itemShape} priority={item === first} className={zoomClass} />
        {item.visualization ? <PictureMark>{t.common.visualization}</PictureMark> : null}
      </LargeViewButton>
    ) : null;
  /** The library's caption under it. A film without one says what it shows, for those who cannot see or hear it. */
  const captionOf = (item: (typeof pictures)[number]) => item.caption || (item.film ? item.alt : "");

  const shapes = rest.map(shapeOf);
  const { rows } = rowsOf(shapes);
  const ask = <AskForOne t={t} href={href} whatsapp={whatsapp} />;
  const note = pictures.length > 0 ? <p className="type-caption mt-6">{kindOfPictures}</p> : null;
  const firstCaption = first && captionOf(first);

  return (
    <div className="section">
      <article className="wrap wrap-break-word">
        <LargeViews
          pictures={photographs.flatMap((item, index) =>
            item.picture
              ? [
                  {
                    picture: item.picture,
                    alt: item.alt,
                    title,
                    ...(photographs.length > 1 ? { text: format(t.product.pictureOf, { number: index + 1, total: photographs.length }) } : {}),
                    ...(item.caption ? { caption: item.caption } : {}),
                  },
                ]
              : [],
          )}
          labels={{ previous: t.common.previous, next: t.common.next, close: t.common.close }}
        >
          <div className={cn("grid gap-6 lg:gap-y-5", place.grid)} style={{ "--shape": shape } as CSSProperties}>
            <div className={cn("@container reveal", place.words)}>
              <nav aria-label={t.product.breadcrumb} className="text-(length:--text-small) text-muted">
                <Link href={href("/creations")} className="py-3.5 hover:text-accent-strong">
                  <span className="link-underline">{texts.title}</span>
                </Link>
              </nav>
              <h1 className={cn("mt-4", isLongTitle(title) && "type-h2", narrow && title.length > 40 && (isLongTitle(title) ? "lg:text-[calc(var(--text-h2)*0.7)]" : "lg:text-(length:--text-h2)"), large && "@min-[36rem]:text-(length:--text-display)")}>{title}</h1>
              {creation.completedOn || creation.madeFrom ? (
                <p className="mt-3 text-muted">
                  {creation.completedOn ? `${format(texts.finished, { month: monthOf(creation.completedOn, locale) })} ` : null}
                  {creation.madeFrom ? <MadeFrom text={texts.madeFrom} name={pick(creation.madeFrom.name, locale)} address={href(`/shop/${creation.madeFrom.slug}`)} /> : null}
                </p>
              ) : null}
            </div>
            {first ? (
              <figure className={place.picture}>
                {draw(first, shape, place === places.across ? "(min-width: 1280px) 76rem, 92vw" : "(min-width: 1024px) 60vw, 92vw", cn(frameClass, "md:grow-0"))}
                {firstCaption ? <figcaption className="type-caption mt-2 line-clamp-3">{firstCaption}</figcaption> : null}
              </figure>
            ) : null}
            {story ? (
              <div className={cn("max-w-(--container-text) space-y-4", place.story)}>
                {story
                  .split(/\n\s*\n/)
                  .filter((part) => part.trim())
                  .map((part, index) => (
                    <p key={index} className="whitespace-pre-line">
                      {part.trim()}
                    </p>
                  ))}
              </div>
            ) : null}
            {/* Under a picture across the page and without a story, the buttons fill the right side. */}
            <div className={place === places.across && !story ? "lg:col-start-2 lg:row-start-2 lg:self-end lg:justify-self-end" : place.buttons}>{ask}</div>
          </div>

          {rows.map((row) => (
            <WallRow
              key={row.groups[0].from}
              row={row}
              shapes={shapes}
              draw={({ index, shape: itemShape, sizes }) => {
                const caption = captionOf(rest[index]);
                return (
                  <figure className="flex grow flex-col">
                    {draw(rest[index], itemShape, sizes, frameClass)}
                    {caption ? <figcaption className="type-caption mt-2 line-clamp-3">{caption}</figcaption> : null}
                  </figure>
                );
              }}
              closing={<ClosingInRow t={t}>{ask}</ClosingInRow>}
            />
          ))}
          {note}
          {rows.length > 0 && !rows.some((row) => row.open) ? <ClosingUnder t={t}>{ask}</ClosingUnder> : null}
        </LargeViews>
      </article>

      {others.length > 0 ? (
        <section aria-labelledby="more" className="wrap mt-(--section-space)">
          <PiecesBesideWords
            pieces={others}
            href={href}
            t={t}
            words={
              <h2 id="more" className="type-h3">
                {texts.more}
              </h2>
            }
            foot={
              <Link href={href("/creations")} className={buttonVariants({ variant: "outline" })}>
                {texts.all} <ArrowRight className="nudge" aria-hidden="true" />
              </Link>
            }
          />
        </section>
      ) : null}
    </div>
  );
}

/** "Made from the design Test Table.", with the name as the link to it in the shop. */
function MadeFrom({ text, name, address }: { text: string; name: string; address: string }) {
  const [before, after = ""] = text.split("{name}");
  return (
    <>
      {before}
      <Link href={address} className="-my-3 inline-block py-3 text-accent-strong">
        <span className="underline decoration-line-strong underline-offset-4 hover:decoration-current">{name}</span>
      </Link>
      {after}
    </>
  );
}
