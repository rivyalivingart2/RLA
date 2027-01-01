import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { infoPages, type InfoSlug } from "@/features/content/info-pages";
import { bodyFor } from "@/features/content/rich-doc";
import { partsOf, type DocPart, type Page, type RichInline, type RichNode } from "@/features/content/types";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { pick } from "@/i18n/localized";
import { RichLine, RichText, shownNodes } from "./rich-text";

const frame = "overflow-hidden rounded-(--radius-image) border border-line bg-surface";

type InfoViewProps = {
  slug: InfoSlug;
  page: Pick<Page, "title" | "body" | "bodyIn" | "pictures">;
  locale: Locale;
  /** The site's fixed text in the page's language. */
  t: Dictionary;
  /** Adds the language to an address of the public site: href("/shop") gives "/en/shop". */
  href: (path: string) => string;
  /** Says under the opening words that the page is a draft. Only the public page has it. */
  notice?: ReactNode;
  /** The information pages that do not open for visitors now: see `closedPages`. The buttons that lead to them are left out. */
  closed?: readonly InfoSlug[];
};

/** The information pages that are hidden, or still drafts once the site is open: those that are not among the pages visitors can read. */
export const closedPages = (readable: Pick<Page, "slug">[]): InfoSlug[] => (Object.keys(infoPages) as InfoSlug[]).filter((slug) => !readable.some((page) => page.slug === slug));

/**
 * An information page (Our story, Process, Materials and care). `infoPages`
 * says how each one is arranged; the words are cut at their large headings,
 * or at the small ones where there are no others. Whatever the owner writes is
 * shown: a first paragraph opens the page, and anything else that stands
 * before the first heading follows it.
 *
 * Everything it shows comes in as props, so the public page and the Studio
 * preview draw a page with the same component and cannot drift apart.
 */
export function InfoView({ slug, page, locale, t, href, notice, closed = [] }: InfoViewProps) {
  const { layout, images } = infoPages[slug];
  const next = infoPages[slug].next.filter((link) => !closed.some((other) => infoPages[other].path === link.path));
  const { doc, lang } = bodyFor({ en: page.body, ...page.bodyIn }, locale);
  const nodes = shownNodes(doc.content, page.pictures);
  const { before, parts } = partsOf(nodes, nodes.some((node) => node.type === "heading" && node.attrs.level === 2) ? 2 : 3);
  const opens = before[0]?.type === "paragraph" ? 1 : 0;
  const lead = before.slice(0, opens);
  const rest = before.slice(opens);

  const title = pick(page.title, locale);
  /** `part` is true for words that stand under a heading already. */
  const text = (content: RichNode[], className?: string, part = true) => (
    <RichText doc={{ type: "doc", content }} locale={locale} lang={lang} pictures={page.pictures} underHeading={part} className={className} />
  );
  const line = (heading: RichInline[]) => (
    <span lang={lang === locale ? undefined : lang}>
      <RichLine parts={heading} locale={locale} />
    </span>
  );
  const picture = (index: number, sizes: string, className: string) => {
    const image = images[index];
    return image ? (
      <div className={`${frame} ${className}`}>
        <Image src={image.src} alt={t.info.images[image.alt]} width={image.width} height={image.height} sizes={sizes} priority={index === 0} className="size-full object-cover" />
      </div>
    ) : null;
  };
  const caption = <figcaption className="type-caption mt-3">{t.product.visualizationNote}</figcaption>;
  const links = next.length > 0 && (
    <div className="mt-12 flex flex-wrap gap-3">
      {next.map((link, index) => (
        <Link key={link.path} href={href(link.path)} className={buttonVariants({ variant: index === 0 ? "primary" : "outline" })}>
          {t.info[link.label]}
        </Link>
      ))}
    </div>
  );

  if (layout === "statement") {
    return (
      <article className="section wrap-anywhere">
        <div className="wrap">
          <h1 className="type-display max-w-[14ch]">{title}</h1>
          <div className="mt-6 max-w-(--container-text)">
            {text(lead, "type-lead")}
            {notice}
          </div>
          <figure className="mt-12">
            <div className="grid items-end gap-4 sm:gap-6 lg:grid-cols-[1.9fr_1fr]">
              {picture(0, "(min-width: 1024px) 62vw, 100vw", "aspect-[16/9]")}
              {picture(1, "(min-width: 1024px) 32vw, 66vw", "aspect-[4/5] w-2/3 justify-self-end lg:w-full lg:translate-y-10")}
            </div>
            {caption}
          </figure>
          <div className="mt-16 lg:mt-24">
            {text(rest, "type-lead max-w-(--container-text) pb-6 lg:pb-8", false)}
            {parts.map((part, index) => (
              <section key={index} className="grid gap-x-16 gap-y-3 py-6 lg:grid-cols-[5fr_7fr] lg:py-8">
                <h2 className="type-h2">{line(part.heading)}</h2>
                {text(part.nodes, "type-lead max-w-(--container-text) lg:pt-2")}
              </section>
            ))}
          </div>
          {links}
        </div>
      </article>
    );
  }

  if (layout === "steps") {
    return (
      <article className="section wrap-anywhere">
        <div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <h1>{title}</h1>
            {text(lead, "type-lead mt-4 max-w-(--container-text)")}
            {notice}
            {text(rest, "mt-8 max-w-(--container-text)", false)}
            {/* The parts are steps taken in order, so they are a numbered list. One part alone is no sequence. */}
            {parts.length > 1 ? (
              <ol className="mt-10">
                {parts.map((part, index) => (
                  <li key={index} className="grid grid-cols-[3rem_1fr] gap-x-4 border-t border-line py-6 first:border-t-0 sm:grid-cols-[4.5rem_1fr]">
                    <span aria-hidden="true" className="type-h2 text-accent">
                      {index + 1}
                    </span>
                    <div>
                      <h2 className="type-h3">{line(part.heading)}</h2>
                      {text(part.nodes, "mt-2")}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              parts.map((part, index) => (
                <section key={index} className="mt-10">
                  <h2 className="type-h3">{line(part.heading)}</h2>
                  {text(part.nodes, "mt-2 max-w-(--container-text)")}
                </section>
              ))
            )}
            {links}
          </div>
          <figure className="lg:sticky lg:top-28 lg:self-start">
            {/* On wide screens the picture is cropped upright, so it is asked for wider than its box. */}
            {picture(0, "(min-width: 1024px) 80vw, 100vw", "aspect-[16/9] lg:aspect-[4/5]")}
            {caption}
          </figure>
        </div>
      </article>
    );
  }

  // What stands before the first heading is a group as well, one without a heading.
  const groups: DocPart[] = [...(rest.length > 0 ? [{ heading: [], nodes: rest }] : []), ...parts];
  return (
    <article className="section wrap-anywhere">
      <div className="wrap">
        <div className="max-w-(--container-text)">
          <h1>{title}</h1>
          {text(lead, "type-lead mt-4")}
          {notice}
        </div>
        {groups.map((part, index) => (
          <Group
            key={index}
            part={part}
            text={text}
            line={line}
            side={
              images[index] ? (
                <figure className={part.heading.length > 0 ? "mt-8 max-w-xs" : "max-w-xs"}>
                  {picture(index, "320px", "aspect-[4/5]")}
                  {caption}
                </figure>
              ) : null
            }
          />
        ))}
        {links}
      </div>
    </article>
  );
}

type GroupProps = { part: DocPart; side: ReactNode; text: (content: RichNode[], className?: string, part?: boolean) => ReactNode; line: (heading: RichInline[]) => ReactNode };

/** One large part of a page: its heading stays in view at the side while its smaller parts scroll past. */
function Group({ part, side, text, line }: GroupProps) {
  const { before, parts } = partsOf(part.nodes, 3);
  const Small = part.heading.length > 0 ? "h3" : "h2";
  // One paragraph introduces the smaller parts, beside them. More than that is read in the wide column.
  const beside = parts.length > 0 && before.length === 1 && before[0].type === "paragraph";
  return (
    <section className="mt-16 grid gap-x-16 gap-y-8 lg:mt-24 lg:grid-cols-[5fr_7fr]">
      <div className="lg:sticky lg:top-28 lg:self-start">
        {part.heading.length > 0 ? <h2 className="type-h2">{line(part.heading)}</h2> : null}
        {beside ? text(before, "mt-4") : null}
        {side}
      </div>
      <div>
        {beside ? null : text(before, "mb-6 max-w-(--container-text)")}
        {parts.map((small, index) => (
          <div key={index} className="border-t border-line py-6 first:border-t-0 first:pt-0">
            <Small className="type-h3">{line(small.heading)}</Small>
            {text(small.nodes, "mt-2 max-w-(--container-text)")}
          </div>
        ))}
      </div>
    </section>
  );
}
