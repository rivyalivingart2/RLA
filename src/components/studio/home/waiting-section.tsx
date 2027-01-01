import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { HeadingWords } from "@/components/site/home/section";
import { buttonVariants } from "@/components/ui/button";
import type { HomeSection, HomeSectionKey } from "@/features/home/sections";

/** What a section that waits for something is filled with later, and where its button leads. Without a `path` the button leads to nothing yet, so it is left out. */
const fillings: Partial<Record<HomeSectionKey, { later: string; path?: string }>> = {
  creations: { later: "No finished piece is published yet. Up to three stand here by themselves once there is one." },
  arrivals: { later: "The new products are added here by themselves once there are enough of them.", path: "/shop" },
  testimonials: { later: "No testimonial is published yet. The first one of the list stands here by itself once there is one." },
  instagram: { later: "No Instagram post is shown yet. Up to three stand here by themselves once there is one." },
  journal: { later: "The latest articles are added here by themselves once the first one is published.", path: "/journal" },
};

type WaitingSectionProps = {
  section: HomeSection;
  /** Adds the language to an address of the public site. */
  href: (path: string) => string;
};

/**
 * A section of the home page that has nothing to show yet, in the preview:
 * its own words as they will read, so that they can be looked at before they
 * are published, and a line that says what is added by itself. No stand-in
 * pieces or articles are drawn.
 */
export function WaitingSection({ section: { key, texts }, href }: WaitingSectionProps) {
  const filling = fillings[key];
  if (!filling) return null;
  const { later, path } = filling;
  return (
    <section aria-labelledby={`${key}-waiting`} className="section wrap-break-word">
      <div className="wrap flex flex-col items-start gap-6">
        <div>
          <h2 id={`${key}-waiting`}>
            <HeadingWords texts={texts} />
          </h2>
          {texts.body ? <p className="mt-3 max-w-md text-muted">{texts.body}</p> : null}
        </div>
        <p lang="en" className="type-studio-body max-w-md text-muted">
          {later} Until then only the words are shown.
        </p>
        {path ? (
          <Link href={href(path)} className={buttonVariants({ variant: "outline" })}>
            {texts.button} <ArrowRight className="nudge" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
    </section>
  );
}
