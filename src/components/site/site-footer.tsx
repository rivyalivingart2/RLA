import Link from "next/link";
import { Suspense } from "react";
import { getText } from "@/i18n/server";
import { siteConfig, siteNav } from "@/lib/site-config";
import { LanguageSwitcher } from "./language-switcher";

export async function SiteFooter() {
  const { locale, t, href } = await getText();

  return (
    <footer className="section glow-emerald mt-auto pb-8">
      <div className="wrap flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
        <div>
          <p className="font-serif text-2xl">{siteConfig.name}</p>
          <p className="eyebrow mt-3">{t.site.slogan}</p>
        </div>
        <div className="flex flex-col gap-1 lg:items-end">
          <nav aria-label={t.nav.footer} className="type-nav flex flex-wrap gap-x-8">
            {siteNav.map((item) => (
              <Link key={item.path} href={href(item.path)} className="flex min-h-12 items-center text-foreground transition-colors duration-(--duration-micro) hover:text-accent-strong">
                <span className="link-underline pb-1">{t.nav[item.key]}</span>
              </Link>
            ))}
          </nav>
          <Suspense fallback={null}>
            <LanguageSwitcher current={locale} label={t.nav.language} />
          </Suspense>
        </div>
      </div>
    </footer>
  );
}
