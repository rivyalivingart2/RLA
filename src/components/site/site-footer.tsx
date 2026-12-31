import Link from "next/link";
import { Suspense } from "react";
import { InstagramIcon } from "@/components/icons";
import { getPages } from "@/features/content/queries";
import { getContactDetails } from "@/features/settings/queries";
import { pick } from "@/i18n/localized";
import { getText } from "@/i18n/server";
import { footerNav, siteConfig, siteNav } from "@/lib/site-config";
import { LanguageSwitcher } from "./language-switcher";

export async function SiteFooter() {
  const { locale, t, href } = await getText();
  const pages = await getPages();
  const { instagram } = await getContactDetails();
  const slugs = new Set(pages.map((page) => page.slug));
  const policies = pages.filter((page) => page.kind === "policy");
  const more = footerNav.filter((item) => slugs.has(item.page));

  return (
    <footer className="section glow-emerald mt-auto pb-8">
      <div className="wrap flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
        <div>
          <p className="font-serif text-2xl">{siteConfig.name}</p>
          <p className="eyebrow mt-3">{t.site.slogan}</p>
          {instagram ? (
            <a href={instagram} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-2 text-(length:--text-small) text-muted transition-colors duration-(--duration-micro) hover:text-accent-strong">
              <InstagramIcon className="size-5" />
              <span className="link-underline pb-0.5">{t.contact.instagram}</span>
            </a>
          ) : null}
        </div>
        <div className="flex flex-col gap-1 lg:items-end">
          <nav aria-label={t.nav.footer} className="type-nav flex flex-wrap gap-x-8">
            {siteNav
              .filter((item) => !item.page || slugs.has(item.page))
              .map((item) => (
              <Link key={item.path} href={href(item.path)} className="flex min-h-12 items-center text-foreground transition-colors duration-(--duration-micro) hover:text-accent-strong">
                <span className="link-underline pb-1">{t.nav[item.key]}</span>
              </Link>
              ))}
          </nav>
          {more.length + policies.length > 0 ? (
            <nav aria-label={t.nav.information} className="flex flex-wrap gap-x-6 text-(length:--text-small) text-muted lg:justify-end">
              {more.map((item) => (
                <Link key={item.path} href={href(item.path)} className="flex min-h-11 items-center transition-colors duration-(--duration-micro) hover:text-accent-strong">
                  <span className="link-underline pb-0.5">{t.nav[item.key]}</span>
                </Link>
              ))}
              {policies.map((page) => (
                <Link key={page.slug} href={href(`/policies/${page.slug}`)} className="flex min-h-11 items-center transition-colors duration-(--duration-micro) hover:text-accent-strong">
                  <span className="link-underline pb-0.5">{pick(page.title, locale)}</span>
                </Link>
              ))}
            </nav>
          ) : null}
          <Suspense fallback={null}>
            <LanguageSwitcher current={locale} label={t.nav.language} />
          </Suspense>
        </div>
      </div>
    </footer>
  );
}
