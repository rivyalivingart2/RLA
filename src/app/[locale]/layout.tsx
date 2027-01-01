import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, locales } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { siteConfig } from "@/lib/site-config";
import { siteFonts } from "../fonts";
import "../globals.css";
import { sharedMetadata, sharedViewport } from "../shared-metadata";

/** The public site is built once for each language: /en, /hi and /gu. */
export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return sharedMetadata;
  return {
    ...sharedMetadata,
    title: { default: siteConfig.name, template: `%s | ${siteConfig.name}` },
    description: getDictionary(locale).site.description,
  };
}

export const viewport = sharedViewport;

/** Outer frame of every public page. The address's first part is the language. */
export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    // The header stays in view: what the Tab key or a link scrolls to stops below it, not under it.
    <html lang={locale} className={`${siteFonts} h-full scroll-pt-24`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
