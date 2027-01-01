import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ShownAnnouncement } from "@/features/settings/announcement";
import { cn } from "@/lib/utils";

type AnnouncementBarProps = {
  announcement: ShownAnnouncement;
  /** What the bar is, for screen readers, in the page's language. */
  label: string;
  /** True where Studio shows how the bar looks. Its link is then drawn but cannot be pressed. */
  preview?: boolean;
};

/**
 * One line above the header, written by the owner on the Settings screen. It
 * comes with the page's own HTML and cannot be closed, so nothing on the page
 * ever moves because of it. It scrolls away, and the header stays. With a
 * link the whole bar can be pressed.
 */
export function AnnouncementBar({ announcement: { text, locale, link }, label, preview = false }: AnnouncementBarProps) {
  const Arrow = link?.external ? ArrowUpRight : ArrowRight;
  // The arrow stays beside the last word, unless that word alone could fill a phone.
  const last = text.slice(text.lastIndexOf(" ") + 1);
  const before = text.slice(0, text.length - last.length);
  const underlined = "underline-offset-4 group-hover:underline group-focus-visible:underline";
  const line = (
    <span lang={locale} className="max-w-240 text-balance wrap-anywhere">
      {link ? (
        <>
          {before ? <span className={underlined}>{before}</span> : null}
          <span className={cn(last.length <= 20 && "whitespace-nowrap")}>
            <span className={underlined}>{last}</span>
            <Arrow aria-hidden="true" className="ml-2 inline size-4 align-[-0.2em] text-accent-strong" />
          </span>
        </>
      ) : (
        text
      )}
    </span>
  );
  const box = "group flex min-h-11 items-center justify-center px-(--gutter) py-2.5 text-center text-(length:--text-small) leading-normal font-medium";

  return (
    <div role="region" aria-label={label} className="bg-(image:--gradient-pour) text-foreground">
      {!link || preview ? (
        <p className={box}>{line}</p>
      ) : link.external ? (
        <a href={link.href} target="_blank" rel="noopener noreferrer" className={cn(box, "focus-visible:-outline-offset-4")}>
          {line}
        </a>
      ) : (
        <Link href={link.href} className={cn(box, "focus-visible:-outline-offset-4")}>
          {line}
        </Link>
      )}
    </div>
  );
}
