import Link from "next/link";
import { cn } from "@/lib/utils";

/** Links in one box that show the same page in another way, such as the orders as a list or as a board. The one that is on is marked. More than three do not fit on one line of a phone, and stand there two by two. */
export function ViewSwitch({ label, views }: { label: string; views: readonly { text: string; href: string; current: boolean }[] }) {
  return (
    <nav aria-label={label} className={cn("flex w-fit max-w-full shrink-0 flex-wrap overflow-hidden rounded-(--radius-button) border border-line-strong", views.length > 3 && "max-sm:grid max-sm:w-full max-sm:grid-cols-2")}>
      {views.map(({ text, href, current }) => (
        <Link
          key={href}
          href={href}
          aria-current={current ? "page" : undefined}
          className="type-nav flex min-h-11 items-center px-4 text-muted transition-colors duration-(--duration-micro) -outline-offset-2! hover:text-accent-strong aria-[current]:bg-surface-raised aria-[current]:text-accent-strong"
        >
          {text}
        </Link>
      ))}
    </nav>
  );
}
