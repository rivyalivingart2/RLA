"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LOCALE_COOKIE, localeNames, localePath, locales, splitLocale, type Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";

/** Saves the chosen language in the browser for a year. The proxy reads it on the next visit. */
function remember(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * Links to the same page in each language. Choosing one is remembered for a
 * year, so a later visit to the bare address opens in that language.
 */
export function LanguageSwitcher({ current, label, className }: { current: Locale; label: string; className?: string }) {
  const { path } = splitLocale(usePathname());

  return (
    <nav aria-label={label} className={cn("flex flex-wrap items-center gap-x-5 gap-y-1", className)}>
      {locales.map((locale) => (
        <Link
          key={locale}
          href={localePath(locale, path)}
          lang={locale}
          hrefLang={locale}
          aria-current={locale === current ? "true" : undefined}
          onClick={() => remember(locale)}
          className="flex min-h-12 items-center text-(length:--text-small) text-muted transition-colors duration-(--duration-micro) hover:text-accent-strong aria-[current]:text-accent-strong"
        >
          <span className="link-underline pb-1">{localeNames[locale]}</span>
        </Link>
      ))}
    </nav>
  );
}
