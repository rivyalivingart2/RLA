import { ChevronRight } from "lucide-react";
import Link from "next/link";

/**
 * The trail of Studio pages above the one being shown, such as
 * Products > River Channel. An item with an `href` is a link; the last item is
 * the page itself.
 */
export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-1 text-(length:--text-small) text-muted">
      <ol role="list" className="flex flex-wrap items-center gap-x-1">
        {items.map((item, index) => {
          const current = index === items.length - 1 ? "page" : undefined;
          return (
            <li key={`${index} ${item.label}`} className="flex min-w-0 items-center gap-x-1">
              {index > 0 ? <ChevronRight aria-hidden="true" className="size-4 shrink-0" /> : null}
              {item.href ? (
                <Link href={item.href} aria-current={current} className="flex min-h-11 items-center wrap-anywhere transition-colors duration-(--duration-micro) hover:text-accent-strong">
                  <span className="link-underline">{item.label}</span>
                </Link>
              ) : (
                <span aria-current={current} className="flex min-h-11 items-center wrap-anywhere text-foreground">
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
