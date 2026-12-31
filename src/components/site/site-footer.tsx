import Link from "next/link";
import { siteConfig, siteNav } from "@/lib/site-config";

export function SiteFooter() {
  return (
    <footer className="band-forest mt-auto border-t border-line">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-end justify-between gap-6 px-5 py-10 sm:px-8">
        <div>
          <p className="font-serif text-2xl">{siteConfig.name}</p>
          <p className="eyebrow mt-3">{siteConfig.slogan}</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
          {siteNav.map((item) => (
            <Link key={item.href} href={item.href} className="hover:text-accent-strong">
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
