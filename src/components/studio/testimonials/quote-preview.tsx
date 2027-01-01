"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Quote } from "@/components/site/testimonials/quote";
import { Hint } from "@/components/studio/editor/editor-parts";
import type { DocPicture } from "@/features/content/types";
import type { TestimonialDoc } from "@/features/testimonials/doc";
import { testimonialFromDoc } from "@/features/testimonials/types";
import { languageName, locales, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";

/** The website's own background, letters and text size. */
const site = "canvas type-body overflow-hidden rounded-(--radius-card) border border-line font-sans";

/**
 * A testimonial as visitors will see it, drawn from what stands in the fields
 * now by the website's own part: once as wide as a phone, and once as wide as
 * the page on a computer, made smaller to fit.
 */
export function QuotePreview({ id, doc, photo }: { id: string; doc: TestimonialDoc; photo: DocPicture | undefined }) {
  const [asked, setAsked] = useState<Locale>("en");
  const written = locales.filter((locale) => locale === "en" || doc.quote[locale]?.trim() || doc.authorDetail[locale]?.trim());
  // The translation that was looked at may be emptied meanwhile.
  const locale = written.includes(asked) ? asked : "en";
  if (!doc.quote.en.trim()) return <Hint>It shows here once there is a quote.</Hint>;

  const quote = <Quote testimonial={testimonialFromDoc(id, doc, photo, locale)} locale={locale} t={getDictionary(locale)} />;
  return (
    <div className="flex flex-col gap-5">
      {written.length > 1 ? (
        <div role="group" aria-label="Language shown" className="flex flex-wrap gap-2">
          {written.map((language) => (
            <button
              key={language}
              type="button"
              aria-pressed={language === locale}
              onClick={() => setAsked(language)}
              className="min-h-11 rounded-(--radius-button) border border-line px-3 transition-colors duration-(--duration-micro) hover:border-gold aria-pressed:border-gold aria-pressed:text-accent-strong"
            >
              {languageName[language]}
            </button>
          ))}
        </div>
      ) : null}
      <div>
        <p className="type-caption mb-2">On a phone</p>
        <div className={`${site} max-w-90 px-5 py-8`}>{quote}</div>
      </div>
      {/* The same words once more, so only for the eye. */}
      <div aria-hidden="true">
        <p className="type-caption mb-2">On a computer, made smaller</p>
        <Smaller>{quote}</Smaller>
      </div>
    </div>
  );
}

/** Draws something at the width the website's page has on a computer, and makes the whole of it smaller until it fits. */
function Smaller({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 0.5, height: 0 });

  useEffect(() => {
    const outer = frame.current;
    const inner = page.current;
    if (!outer || !inner) return;
    const measure = () => {
      const scale = Math.min(1, outer.clientWidth / inner.offsetWidth);
      setFit({ scale, height: inner.offsetHeight * scale });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(outer);
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={frame} className={site} style={{ height: fit.height || undefined }}>
      <div ref={page} className="w-320 origin-top-left px-8 py-12" style={{ transform: `scale(${fit.scale})` }}>
        {children}
      </div>
    </div>
  );
}
