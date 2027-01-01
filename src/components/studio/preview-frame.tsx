import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { NewTabLinks } from "@/components/studio/new-tab-links";
import { StickyBar } from "@/components/studio/sticky-bar";
import { buttonVariants } from "@/components/ui/button";
import { Notice, Skeleton } from "@/components/ui/notice";
import { isLocale, languageName, locales, type Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";

/** The language that `?lang=hi` or `?lang=gu` asks for. English otherwise. */
export const previewLocale = (lang: string | string[] | undefined): Locale => (typeof lang === "string" && isLocale(lang) ? lang : "en");

type PreviewFrameProps = {
  /** What is shown, when the page under the bar does not say it. */
  title?: string;
  /** The address of the preview itself, without the language. */
  address: string;
  /** Where the preview was opened from. */
  back: { label: string; href: string };
  locale: Locale;
  /** Which version is shown, and what visitors see meanwhile. */
  line: string;
  /** What the person should know before publishing. */
  notes?: string[];
  /** Anything else that stands between the bar and the page. */
  notice?: ReactNode;
  /** What of the public page is left out here, in a sentence or two. */
  leftOut: string;
  /** The public page. */
  children: ReactNode;
};

/**
 * Every preview of Studio: the bar that says what is shown, in which
 * language, and under it the public page at the whole width of the window,
 * outside the Studio menu.
 */
export function PreviewFrame({ title = "Preview", address, back, locale, line, notes = [], notice, leftOut, children }: PreviewFrameProps) {
  return (
    <>
      {/* From 1,024 px the bar is a single row, and it stays in view while the page below is read. */}
      <StickyBar role="region" aria-label="About this preview" className="border-b border-line bg-background/95 backdrop-blur-sm lg:sticky lg:top-0 lg:z-(--z-header)">
        <div className="wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-2">
          <div className="min-w-0 flex-1 basis-72">
            <p>
              <strong className="font-semibold">{title}.</strong> This is not public.
            </p>
            <p className="text-(length:--text-small) text-muted wrap-anywhere">{line}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <nav aria-label="Language of the preview" className="flex flex-wrap gap-2">
              {locales.map((language) => (
                <Link
                  key={language}
                  href={language === "en" ? address : `${address}?lang=${language}`}
                  aria-current={language === locale ? "page" : undefined}
                  className="flex min-h-11 items-center rounded-(--radius-button) border border-line px-3 transition-colors duration-(--duration-micro) hover:text-accent-strong aria-[current=page]:border-gold aria-[current=page]:text-accent-strong"
                >
                  {languageName[language]}
                </Link>
              ))}
            </nav>
            <Link href={back.href} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "min-h-11")}>
              {back.label}
            </Link>
          </div>
        </div>
      </StickyBar>

      <section aria-label="What to know about this preview" className="wrap flex flex-col gap-2 py-2">
        {notes.length > 0 ? (
          <Notice tone="warning" title="Before you publish" className="mt-1">
            <ul className="grid gap-1">
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </Notice>
        ) : null}
        {notice}
        <details className="group text-(length:--text-small) text-muted">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-(--radius-button) [&::-webkit-details-marker]:hidden">
            <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-accent transition-transform duration-(--duration-micro) group-open:rotate-90" />
            How the preview differs from the website
          </summary>
          <div className="flex max-w-(--container-text) flex-col gap-1 pb-2">
            <p>Only saved work is shown. If you have changed something in the editor since, save the draft there and reload this page.</p>
            <p>{leftOut}</p>
            {locale === "en" ? null : <p>A text with no {languageName[locale]} translation yet is shown in English, as on the website.</p>}
          </div>
        </details>
      </section>

      {/* From here down it is the public page: the site's own background, fonts and text size over the full width, in the chosen language. */}
      <main lang={locale} aria-label="The page as visitors would see it" className="canvas type-body flex-1 font-sans">
        <NewTabLinks>{children}</NewTabLinks>
      </main>
    </>
  );
}

/** Holds the place of the bar and the page while the record is read. */
export function PreviewSkeleton() {
  return (
    <div className="wrap py-2">
      <p role="status" className="sr-only">
        Loading the preview
      </p>
      <Skeleton className="h-12 w-full" />
      <Skeleton className="mt-6 h-[70vh] w-full rounded-(--radius-card)" />
    </div>
  );
}
