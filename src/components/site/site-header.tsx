import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { getPages } from "@/features/content/queries";
import { getText } from "@/i18n/server";
import { siteConfig, siteNav } from "@/lib/site-config";
import { LanguageSwitcher } from "./language-switcher";
import { MobileMenu } from "./mobile-menu";

export async function SiteHeader() {
  const { locale, t, href } = await getText();
  const pages = new Set((await getPages()).map((page) => page.slug));
  const links = siteNav.filter((item) => !item.page || pages.has(item.page)).map((item) => ({ href: href(item.path), label: t.nav[item.key] }));

  return (
    <header className="sticky top-0 z-(--z-header) bg-scrim backdrop-blur-md">
      <div className="wrap flex items-center justify-between gap-8 py-2">
        <Link href={href("/")} aria-label={t.nav.home}>
          <Image
            src="/brand/rivyalivingart-logo-horizontal-on-dark.png"
            alt={siteConfig.name}
            width={2172}
            height={724}
            priority
            sizes="192px"
            className="h-14 w-auto sm:h-16"
          />
        </Link>

        <div className="hidden items-center gap-10 lg:flex">
          <nav aria-label={t.nav.main} className="type-nav flex items-center gap-8">
            {links.map((link) => (
              <Link key={link.href} href={link.href} className="flex min-h-12 items-center text-foreground transition-colors duration-(--duration-micro) hover:text-accent-strong">
                <span className="link-underline pb-1">{link.label}</span>
              </Link>
            ))}
          </nav>
          <Suspense fallback={null}>
            <LanguageSwitcher current={locale} label={t.nav.language} />
          </Suspense>
        </div>

        <MobileMenu links={links} labels={{ menu: t.nav.menu, close: t.nav.closeMenu, main: t.nav.main }}>
          <Suspense fallback={null}>
            <LanguageSwitcher current={locale} label={t.nav.language} />
          </Suspense>
        </MobileMenu>
      </div>
    </header>
  );
}
