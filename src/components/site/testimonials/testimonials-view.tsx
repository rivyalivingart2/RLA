import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { Testimonial } from "@/features/testimonials/types";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { Quote } from "./quote";

type TestimonialsViewProps = {
  /** In their order, at least one. */
  testimonials: Testimonial[];
  locale: Locale;
  /** The site's fixed text in the page's language. */
  t: Dictionary;
  /** Adds the language to an address of the public site: href("/shop") gives "/en/shop". */
  href: (path: string) => string;
  /** True while there are finished pieces to lead to. Else the second button leads to the shop. */
  creations?: boolean;
};

/** Everything customers told the studio, on one page: words alone, with the name changing sides. No average, no count, nothing that moves. */
export function TestimonialsView({ testimonials, locale, t, href, creations = false }: TestimonialsViewProps) {
  const texts = t.testimonials;
  return (
    <div className="section">
      <div className="wrap">
        <div className="reveal">
          <h1>
            {texts.lead} <span className="accent-words whitespace-nowrap">{texts.accent}</span>
          </h1>
          <p className="type-lead mt-3 max-w-(--container-text) text-muted">{texts.intro}</p>
        </div>
        <ul role="list" className="mt-12 flex flex-col gap-12 md:mt-16 md:gap-16">
          {testimonials.map((testimonial, index) => (
            <li key={testimonial.id}>
              <Quote testimonial={testimonial} locale={locale} t={t} flip={index % 2 === 1} />
            </li>
          ))}
        </ul>
        <div className="mt-14 flex flex-wrap gap-3">
          <Link href={href("/custom-order")} className={buttonVariants()}>
            {texts.order}
          </Link>
          <Link href={href(creations ? "/creations" : "/shop")} className={buttonVariants({ variant: "outline" })}>
            {creations ? texts.creations : texts.shop}
          </Link>
        </div>
      </div>
    </div>
  );
}
