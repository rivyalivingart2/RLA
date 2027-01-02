import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { QuoteSignature, QuoteWords } from "@/components/site/testimonials/quote";
import { buttonVariants } from "@/components/ui/button";
import type { Testimonial } from "@/features/testimonials/types";
import { HeadingWords, type HomeSectionProps } from "./section";

type TestimonialsProps = HomeSectionProps & {
  /** In the owner's order. The first one is shown. */
  testimonials: Testimonial[];
};

/** One testimonial, large: the small heading at the left with the name at its foot, the words at the right. The button is there once there is more to read. */
export function Testimonials({ section: { texts }, testimonials, t, href }: TestimonialsProps) {
  const [first] = testimonials;
  return (
    <section aria-labelledby="testimonials" className="section glow-emerald-right">
      <div className="wrap">
        <div className="@container reveal">
          <div className="grid gap-6 @min-[44rem]:grid-cols-12 @min-[44rem]:grid-rows-[auto_1fr_auto]">
            <div className="@min-[44rem]:col-[1/5] @min-[44rem]:row-start-1">
              <h2 id="testimonials" className="type-h3">
                <HeadingWords texts={texts} />
              </h2>
              {texts.body ? <p className="type-caption mt-2 max-w-xs @min-[44rem]:pr-8">{texts.body}</p> : null}
            </div>
            <figure className="contents">
              <QuoteWords testimonial={first} className="@min-[44rem]:col-[5/-1] @min-[44rem]:row-[1/3]" />
              <QuoteSignature testimonial={first} t={t} className="@min-[44rem]:col-[1/5] @min-[44rem]:row-start-2 @min-[44rem]:self-end" />
            </figure>
            {testimonials.length > 1 ? (
              <div className="@min-[44rem]:col-[5/-1] @min-[44rem]:row-start-3">
                <Link href={href("/testimonials")} className={buttonVariants({ variant: "outline" })}>
                  {texts.button} <ArrowRight className="nudge" aria-hidden="true" />
                </Link>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
