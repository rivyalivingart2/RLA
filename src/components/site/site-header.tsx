import Link from "next/link";
import { siteNav } from "@/lib/site-config";

export function SiteHeader() {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-5 py-5 sm:px-8">
        <Link href="/" aria-label="Rivya Living Art, home" className="leading-none">
          <span className="block font-serif text-3xl tracking-tight">Rivya</span>
          <span className="mt-1 block font-mono text-[0.7rem] tracking-[0.2em] text-muted">LIVING ART</span>
        </Link>
        <nav aria-label="Main" className="flex flex-wrap items-center gap-x-7 gap-y-2 text-sm">
          {siteNav.map((item) => (
            <Link key={item.href} href={item.href} className="py-2 text-muted hover:text-bronze-hover">
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
