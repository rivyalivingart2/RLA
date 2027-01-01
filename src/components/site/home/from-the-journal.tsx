import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { isLongTitle } from "@/components/site/article-view";
import { SitePicture } from "@/components/site/picture";
import { buttonVariants } from "@/components/ui/button";
import type { PostSummary } from "@/features/content/queries";
import { pick } from "@/i18n/localized";
import { cn } from "@/lib/utils";
import { HeadingWords, type HomeSectionProps } from "./section";

type FromTheJournalProps = HomeSectionProps & {
  /** The latest published articles, the newest first, 1 to 3 of them. */
  posts: PostSummary[];
};

/**
 * The latest articles, as a page of a printed journal: the heading at the
 * left, the newest article at the right. Only the newest shows its cover, so
 * articles with and without one stand together. Without a cover its title is
 * larger, unless it is a long one, and the other articles stand under it
 * instead of at the left.
 */
export function FromTheJournal({ section: { texts }, posts, locale, t, href }: FromTheJournalProps) {
  const [newest, ...others] = posts;
  const { cover } = newest;
  const title = pick(newest.title, locale);
  const excerpt = pick(newest.excerpt, locale);
  const caption = [newest.topics[0], cover?.visualization ? t.common.visualization : undefined].filter(Boolean);

  // Where the parts stand on a wide screen. Beside a cover that is taller, the left side is at its middle when there is nothing else to read, else the other articles stand on the base line.
  const alone = others.length === 0;
  const places = cover
    ? alone
      ? { rows: "lg:grid-rows-[1fr_auto_auto_1fr]", heading: "lg:row-start-2", newest: "lg:row-span-4", others: "", button: "lg:row-start-3" }
      : { rows: "lg:grid-rows-[1fr_auto_auto]", heading: "lg:row-start-1", newest: "lg:row-span-3", others: "lg:col-start-1 lg:row-start-2", button: "lg:row-start-3" }
    : { rows: "lg:grid-rows-[auto_1fr]", heading: "lg:row-start-1", newest: "lg:row-span-2", others: "lg:col-start-2 lg:row-start-3", button: "lg:row-start-2" };

  return (
    <section aria-labelledby="journal" className="section glow-navy wrap-break-word">
      <div className={cn("wrap grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]", places.rows)}>
        <div className={cn("reveal lg:col-start-1", places.heading)}>
          <h2 id="journal">
            <HeadingWords texts={texts} />
          </h2>
          {texts.body ? <p className="mt-3 max-w-md text-muted">{texts.body}</p> : null}
        </div>

        <article className={cn("reveal lg:col-start-2 lg:row-start-1", places.newest)}>
          <Link href={href(`/journal/${newest.slug}`)} className="group block">
            {cover ? (
              // The picture fades into the page, and the title stands in the part that is fading.
              <div className="relative aspect-[16/10] overflow-hidden rounded-(--radius-image) [mask-image:linear-gradient(to_bottom,black_45%,transparent_95%)]">
                <SitePicture
                  picture={cover}
                  alt={pick(cover.alt, locale)}
                  sizes="(min-width: 1024px) 54vw, 92vw"
                  frame={16 / 10}
                  className="transition-transform duration-700 ease-(--ease-luxury) group-hover:scale-[1.03] motion-reduce:transition-none"
                />
              </div>
            ) : null}
            <h3 className={cn("relative transition-colors duration-(--duration-micro) group-hover:text-accent-strong", "type-h2", cover ? "-mt-10 lg:-mt-20" : !isLongTitle(title) && "lg:text-(length:--text-h1)")}>{title}</h3>
            {excerpt ? <p className="type-lead mt-3 max-w-(--container-text) max-lg:line-clamp-4">{excerpt}</p> : null}
            {caption.length > 0 ? <p className="type-caption mt-3">{caption.length > 1 ? `${caption.join(". ")}.` : caption[0]}</p> : null}
          </Link>
        </article>

        {alone ? null : (
          <ul role="list" className={cn("grid gap-x-10 gap-y-6 md:grid-cols-2", cover && "lg:grid-cols-1", places.others)}>
            {others.map((post) => (
              <li key={post.slug}>
                <Link href={href(`/journal/${post.slug}`)} className="group block">
                  <h3 className="transition-colors duration-(--duration-micro) group-hover:text-accent-strong">{pick(post.title, locale)}</h3>
                  {post.topics[0] ? <p className="type-caption mt-1">{post.topics[0]}</p> : null}
                </Link>
              </li>
            ))}
          </ul>
        )}

        <div className={cn("lg:col-start-1", places.button)}>
          <Link href={href("/journal")} className={buttonVariants({ variant: "outline" })}>
            {texts.button} <ArrowRight className="nudge" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
