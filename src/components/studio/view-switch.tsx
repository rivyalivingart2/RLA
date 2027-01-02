import Link from "next/link";

/** Links in one box that show the same page in another way, such as the orders as a list or as a board. The one that is on is marked. */
export function ViewSwitch({ label, views }: { label: string; views: readonly { text: string; href: string; current: boolean }[] }) {
  return (
    <nav aria-label={label} className="flex w-fit shrink-0 overflow-hidden rounded-(--radius-button) border border-line-strong">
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
