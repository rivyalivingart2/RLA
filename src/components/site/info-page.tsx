import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { infoPages, type InfoSlug } from "@/features/content/info-pages";
import { getPage } from "@/features/content/queries";
import { partsOf, type DocPart, type RichNode } from "@/features/content/types";
import { pick } from "@/i18n/localized";
import { currentLocale, getText } from "@/i18n/server";
import { DraftNotice } from "./draft-notice";
import { RichLine, RichText } from "./rich-text";

const frame = "overflow-hidden rounded-(--radius-image) border border-line bg-surface";
const text = (nodes: RichNode[], className?: string) => (nodes.length > 0 ? <RichText doc={{ type: "doc", content: nodes }} className={className} /> : null);

export async function infoMetadata(slug: InfoSlug): Promise<Metadata> {
  const page = await getPage(slug);
  if (!page) return {};
  return { title: pick(page.title, await currentLocale()), robots: page.status === "draft" ? { index: false } : undefined };
}

/**
 * An information page (Our story, Process, Materials and care). The words come
 * from the `pages` table; `infoPages` says how each one is arranged.
 */
export async function InfoPage({ slug }: { slug: InfoSlug }) {
  const { locale, t, href } = await getText();
  const page = await getPage(slug);
  if (!page || page.kind !== "info") notFound();

  const { layout, images, next } = infoPages[slug];
  const { before: lead, parts } = partsOf(page.body.content, 2);
  const title = pick(page.title, locale);
  const picture = (index: number, sizes: string, className: string) => {
    const image = images[index];
    return image ? (
      <div className={`${frame} ${className}`}>
        <Image src={image.src} alt={t.info.images[image.alt]} width={image.width} height={image.height} sizes={sizes} priority={index === 0} className="size-full object-cover" />
      </div>
    ) : null;
  };
  const caption = <figcaption className="type-caption mt-3">{t.product.visualizationNote}</figcaption>;
  const links = (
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
      <article className="section">
        <div className="wrap">
          <h1 className="type-display max-w-[14ch]">{title}</h1>
          <div className="mt-6 max-w-(--container-text)">
            {text(lead, "type-lead")}
            <DraftNotice status={page.status} className="mt-6" />
          </div>
          <figure className="mt-12">
            <div className="grid items-end gap-4 sm:gap-6 lg:grid-cols-[1.9fr_1fr]">
              {picture(0, "(min-width: 1024px) 62vw, 100vw", "aspect-[16/9]")}
              {picture(1, "(min-width: 1024px) 32vw, 66vw", "aspect-[4/5] w-2/3 justify-self-end lg:w-full lg:translate-y-10")}
            </div>
            {caption}
          </figure>
          <div className="mt-16 lg:mt-24">
            {parts.map((part, index) => (
              <section key={index} className="grid gap-x-16 gap-y-3 py-6 lg:grid-cols-[5fr_7fr] lg:py-8">
                <h2 className="type-h2">
                  <RichLine parts={part.heading} />
                </h2>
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
      <article className="section">
        <div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <h1>{title}</h1>
            {text(lead, "type-lead mt-4 max-w-(--container-text)")}
            <DraftNotice status={page.status} className="mt-6" />
            {/* The parts are steps taken in order, so they are a numbered list. */}
            <ol className="mt-10">
              {parts.map((part, index) => (
                <li key={index} className="grid grid-cols-[3rem_1fr] gap-x-4 border-t border-line py-6 first:border-t-0 sm:grid-cols-[4.5rem_1fr]">
                  <span aria-hidden="true" className="type-h2 text-accent">
                    {index + 1}
                  </span>
                  <div>
                    <h2 className="type-h3">
                      <RichLine parts={part.heading} />
                    </h2>
                    {text(part.nodes, "mt-2")}
                  </div>
                </li>
              ))}
            </ol>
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

  return (
    <article className="section">
      <div className="wrap">
        <div className="max-w-(--container-text)">
          <h1>{title}</h1>
          {text(lead, "type-lead mt-4")}
          <DraftNotice status={page.status} className="mt-6" />
        </div>
        {parts.map((part, index) => (
          <Group key={index} part={part} side={
              images[index] ? (
                <figure className="mt-8 max-w-xs">
                  {picture(index, "320px", "aspect-[4/5]")}
                  {caption}
                </figure>
              ) : null
            } />
        ))}
        {links}
      </div>
    </article>
  );
}

/** One large part of a page: its heading stays in view at the side while its smaller parts scroll past. */
function Group({ part, side }: { part: DocPart; side: ReactNode }) {
  const { before, parts } = partsOf(part.nodes, 3);
  return (
    <section className="mt-16 grid gap-x-16 gap-y-8 lg:mt-24 lg:grid-cols-[5fr_7fr]">
      <div className="lg:sticky lg:top-28 lg:self-start">
        <h2 className="type-h2">
          <RichLine parts={part.heading} />
        </h2>
        {text(before, "mt-4")}
        {side}
      </div>
      <div>
        {parts.map((small, index) => (
          <div key={index} className="border-t border-line py-6 first:border-t-0 first:pt-0">
            <h3 className="type-h3">
              <RichLine parts={small.heading} />
            </h3>
            {text(small.nodes, "mt-2 max-w-(--container-text)")}
          </div>
        ))}
      </div>
    </section>
  );
}
