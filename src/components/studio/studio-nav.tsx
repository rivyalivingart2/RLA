"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { studioPart } from "@/lib/site-config";
import { cn } from "@/lib/utils";

type StudioNavProps = { links: { href: string; label: string }[] };

/**
 * The menu of Studio: a column at the side, or a row that scrolls sideways on
 * a narrow screen. A gold line marks the part of Studio the page belongs to, so
 * a product's editor still shows that it is under Products. In the row, that
 * entry is brought into view when it would be past the edge.
 */
export function StudioNav({ links }: StudioNavProps) {
  const pathname = usePathname();
  const row = useRef<HTMLElement>(null);
  const current = studioPart(pathname, links)?.href;

  useEffect(() => {
    const nav = row.current;
    const entry = nav?.querySelector<HTMLElement>("[aria-current]");
    if (!nav || !entry) return;
    const end = entry.offsetLeft + entry.offsetWidth;
    if (entry.offsetLeft >= nav.scrollLeft && end <= nav.scrollLeft + nav.clientWidth) return;
    // Only the row is moved, never the page.
    nav.scrollLeft = entry.offsetLeft - (nav.clientWidth - entry.offsetWidth) / 2;
  }, [current]);

  return (
    <nav ref={row} aria-label="Studio" className="relative flex gap-1 overflow-x-auto px-2 py-3 md:gap-0 lg:mt-2 lg:flex-col lg:gap-1 lg:overflow-visible">
      {links.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={href === current ? (pathname === href ? "page" : "true") : undefined}
          className={cn(
            "relative flex min-h-11 shrink-0 items-center rounded-(--radius-button) px-3 transition-colors duration-(--duration-micro) hover:bg-surface hover:text-accent-strong",
            "aria-[current]:text-accent-strong aria-[current]:after:absolute aria-[current]:after:bg-gold",
            "aria-[current]:after:inset-x-3 aria-[current]:after:bottom-1 aria-[current]:after:h-0.5",
            "lg:aria-[current]:after:inset-x-auto lg:aria-[current]:after:inset-y-3 lg:aria-[current]:after:left-0 lg:aria-[current]:after:h-auto lg:aria-[current]:after:w-0.5",
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
