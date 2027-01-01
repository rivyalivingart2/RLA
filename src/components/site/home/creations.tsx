import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { PiecesBesideWords } from "@/components/site/creations/piece";
import { buttonVariants } from "@/components/ui/button";
import type { CreationSummary } from "@/features/creations/types";
import { HeadingWords, type HomeSectionProps } from "./section";

type CreationsProps = HomeSectionProps & {
  /** One to three finished pieces. See `homeCreations`. */
  pieces: CreationSummary[];
};

/**
 * The newest finished pieces: one row of the wall, with the words at its left.
 * With a single piece the words stand in the middle beside it, and the button
 * leads to the piece itself.
 */
export function Creations({ section: { texts }, pieces, t, href }: CreationsProps) {
  const alone = pieces.length === 1;
  return (
    <section aria-labelledby="creations" className="section">
      <div className="wrap">
        <PiecesBesideWords
          pieces={pieces}
          href={href}
          t={t}
          middle={alone}
          words={
            <>
              <h2 id="creations">
                <HeadingWords texts={texts} />
              </h2>
              {texts.body ? <p className="mt-3 max-w-md text-muted">{texts.body}</p> : null}
            </>
          }
          foot={
            <Link href={href(alone ? `/creations/${pieces[0].slug}` : "/creations")} className={buttonVariants({ variant: "outline" })}>
              {alone ? t.creations.see : texts.button} <ArrowRight className="nudge" aria-hidden="true" />
            </Link>
          }
        />
      </div>
    </section>
  );
}
