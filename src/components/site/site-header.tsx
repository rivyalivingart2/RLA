import Image from "next/image";
import Link from "next/link";
import { siteConfig, siteNav } from "@/lib/site-config";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 bg-[rgb(5_9_8/0.72)] backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-5 py-3 sm:px-8">
        <Link href="/" aria-label={`${siteConfig.name}, home`}>
          <Image
            src="/brand/rivyalivingart-logo-horizontal-on-dark.png"
            alt={siteConfig.name}
            width={2172}
            height={724}
            priority
            sizes="180px"
            className="h-14 w-auto sm:h-16"
          />
        </Link>
        <nav aria-label="Main" className="flex flex-wrap items-center gap-x-7 gap-y-1 text-[0.8125rem] font-semibold tracking-wider">
          {siteNav.map((item) => (
            <Link key={item.href} href={item.href} className="py-2 text-muted hover:text-accent-strong">
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
