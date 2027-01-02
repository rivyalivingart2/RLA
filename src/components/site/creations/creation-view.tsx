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
import { defaultLocale, type Locale } from "@/i18n/config";
import { format, type Dictionary } from "@/i18n/dictionaries";
import { pick } from "@/i18n/localized";
import { cn } from "@/lib/utils";
import { AskForOne, ClosingInRow, ClosingUnder, ShopCall } from "./closing";
import { PiecesBesideWords, withSize } from "./piece";
import { centredRows, frameClass, WallRow, zoomClass } from "./wall";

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

/** From this many characters on, a story has no room in the narrow place beside the picture: beside an upright one on a tablet or a small computer, beside a wider one on every computer. It then stands under both. Under a picture across the page it fills its side alone from there on. */
const longStory = { upright: 500, beside: 280, across: 500 };

const columns = {
  tablet: "md:grid-cols-[minmax(0,1fr)_min(56%,calc(var(--shape)*44rem))] md:gap-x-8 md:gap-y-0",
  wide: "lg:grid-cols-[minmax(0,1fr)_min(66%,calc(var(--shape)*clamp(28rem,78svh,46rem)))] lg:gap-x-14 lg:gap-y-0",
};

/**
 * Where the parts stand beside the first picture. The name, the facts, a short
 * story and the buttons stand together in the middle of its height
 * (`centredRows`). An upright picture has the words beside it on a tablet too.
 */
const places = {
  upright: {
    grid: cn(columns.tablet, columns.wide, centredRows.tablet, centredRows.wide),
    words: "md:col-start-1 md:row-start-2",
    picture: "md:col-start-2 md:row-[1/6] md:self-start",
    story: "md:col-start-1 md:row-start-3 md:mt-5",
    buttons: "md:col-start-1 md:row-start-4 md:mt-7",
  },
  beside: {
    grid: cn(columns.wide, centredRows.wide),
    words: "lg:col-start-1 lg:row-start-2",
    picture: "lg:col-start-2 lg:row-[1/6] lg:self-start",
    story: "lg:col-start-1 lg:row-start-3 lg:mt-5",
    buttons: "lg:col-start-1 lg:row-start-4 lg:mt-7",
  },
  /** As `upright`, with a long story: below 1280 px it goes across under both, in two columns where there is room for them. */
  uprightLong: {
    grid: cn(columns.tablet, columns.wide, centredRows.tablet, centredRows.wide),
    words: "md:col-start-1 md:row-start-2",
    picture: "md:col-start-2 md:row-[1/6] md:self-start",
    story: "md:max-xl:col-span-2 md:max-xl:row-start-6 md:max-xl:mt-8 lg:max-xl:max-w-none lg:max-xl:columns-2 lg:max-xl:gap-x-14 xl:col-start-1 xl:row-start-3 xl:mt-5",
    buttons: "md:col-start-1 md:row-start-4 md:mt-7",
  },
  /** As `beside`, with a long story: it goes across under both, in two columns. */
  besideLong: {
    grid: cn(columns.wide, centredRows.wide),
    words: "lg:col-start-1 lg:row-start-2",
    picture: "lg:col-start-2 lg:row-[1/6] lg:self-start",
    story: "lg:col-span-2 lg:row-start-6 lg:mt-8 lg:max-w-none lg:columns-2 lg:gap-x-14",
    buttons: "lg:col-start-1 lg:row-start-4 lg:mt-7",
  },
  across: {
    grid: "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-16 lg:gap-y-5",
    words: "lg:col-start-1 lg:row-start-2",
    picture: "lg:col-span-2 lg:row-start-1",
    story: "lg:col-start-2 lg:row-span-2 lg:row-start-2",
    buttons: "lg:col-start-1 lg:row-start-3",
  },
  /** As `across`, with a short story or none: the buttons stand at the right as well, so that no empty place is left beside the name. */
  acrossShort: {
    grid: "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-16 lg:gap-y-5",
    words: "lg:col-start-1 lg:row-start-2 lg:row-span-2",
    picture: "lg:col-span-2 lg:row-start-1",
    story: "lg:col-start-2 lg:row-start-2",
    buttons: "lg:col-start-2 lg:row-start-3 lg:mt-1",
  },
} as const;

/** How wide the first picture is drawn, for `SitePicture`. Beside the words it is never higher than 46rem (`columns`), so an upright one takes much less than its share of the page. */
export function firstSizes(shape: number): string {
  if (shape >= acrossFrom) return "(min-width: 1280px) 76rem, 92vw";
  const hung = Math.ceil(shape * 46);
  const wide = `(min-width: 1280px) ${Math.min(50, hung)}rem, (min-width: 1024px) ${hung < 40 ? `${hung}rem` : "62vw"}`;
  return `${wide}, ${shape < 1 ? "(min-width: 768px) 52vw, " : ""}92vw`;
}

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
  const wide = !first || shape >= acrossFrom;
  const long = story.length > (wide ? longStory.across : shape < 1 ? longStory.upright : longStory.beside);
  const place = wide ? (long ? places.across : places.acrossShort) : shape < 1 ? (long ? places.uprightLong : places.upright) : long ? places.besideLong : places.beside;
  // The name has the space to itself: it may be large.
  const large = !story && !wide && title.length <= 40;
  // Beside a wide picture the words have about a third of the page: a longer name is set smaller there.
  const narrow = place === places.beside || place === places.besideLong;

  const photographs = pictures.filter((item) => !item.film);
  const kindOfPictures = photographs.length === 0 ? texts.filmOnly : photographs.length < pictures.length ? texts.photographsAndFilm : photographs.length === 1 ? texts.onePhotograph : texts.photographs;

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
  const films = new Set(rest.flatMap((item, index) => (item.film ? [index] : [])));
  const { rows } = rowsOf(shapes, 0, films);
  const last = rows.at(-1);
  const ask = <AskForOne t={t} href={href} whatsapp={whatsapp} />;
  // With one more row the buttons beside the first picture are still near: the same two again would offer nothing.
  const closing = rows.length > 1 ? ask : <ShopCall t={t} href={href} />;
  /** What the pictures are. It stands directly under the last one. */
  const note = <p className="type-caption mt-3">{kindOfPictures}</p>;
  const firstCaption = first && captionOf(first);
  // Said of the story only: what is fixed text is in the page's language.
  const storyLang = locale === defaultLocale || creation.story?.[locale]?.trim() ? undefined : defaultLocale;

  return (
    <div className="section">
      <article className="wrap wrap-break-word">
        <LargeViews
          pictures={photographs.flatMap((item) =>
            item.picture
              ? [
                  {
                    picture: withSize({ ...item, picture: item.picture }),
                    alt: item.alt,
                    title,
                    // Only ever in Studio's preview: a visualization cannot be published here.
                    caption: [item.visualization ? t.common.visualization : "", item.caption].filter(Boolean).join(". "),
                  },
                ]
              : [],
          )}
          labels={{ previous: t.common.previous, next: t.common.next, close: t.common.close, place: t.common.place }}
        >
          <div className={cn("grid gap-6", place.grid)} style={{ "--shape": shape } as CSSProperties}>
            {/* Not revealed by scrolling: under a wide picture the name begins at the foot of the first screen, where it would stand still half blurred. */}
            <div className={cn("@container", place.words)}>
              {/* Above the heading, whose large letters reach into the space of the link. */}
              <nav aria-label={t.product.breadcrumb} className="relative text-(length:--text-small) text-muted">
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
                {draw(first, shape, firstSizes(shape), cn(frameClass, "md:grow-0"))}
                {firstCaption ? <figcaption className="type-caption mt-2 line-clamp-3">{firstCaption}</figcaption> : null}
                {last ? null : note}
              </figure>
            ) : null}
            {story ? (
              <div lang={storyLang} className={cn("max-w-(--container-text) space-y-4", place.story)}>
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
            <div className={wide && !story ? "lg:col-start-2 lg:row-span-2 lg:row-start-2 lg:self-end lg:justify-self-end" : place.buttons}>{ask}</div>
          </div>

          {rows.map((row) => (
            <WallRow
              key={row.groups[0].from}
              row={row}
              shapes={shapes}
              films={films}
              draw={({ index, shape: itemShape, sizes }) => {
                const caption = captionOf(rest[index]);
                return (
                  <figure className="flex grow flex-col">
                    {draw(rest[index], itemShape, sizes, frameClass)}
                    {caption ? <figcaption className="type-caption mt-2 line-clamp-3">{caption}</figcaption> : null}
                  </figure>
                );
              }}
              note={note}
              closing={<ClosingInRow t={t}>{closing}</ClosingInRow>}
            />
          ))}
          {last && !last.open ? (
            <>
              {note}
              <ClosingUnder t={t}>{closing}</ClosingUnder>
            </>
          ) : null}
        </LargeViews>
      </article>

      {others.length > 0 ? (
        <section aria-labelledby="more" className="wrap mt-(--section-space)">
          <PiecesBesideWords
            pieces={others}
            href={href}
            t={t}
            words={<h2 id="more">{texts.more}</h2>}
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
