import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * The trail of Studio pages above the one being shown, such as
 * Products > River Channel. An item with an `href` is a link; the last item is
 * the page itself. All on one line: a long name is cut, because the page's own
 * heading stands right under it.
 */
export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-1 text-(length:--text-small) text-muted">
      <ol role="list" className="flex items-center gap-x-1">
        {items.map((item, index) => {
          const current = index === items.length - 1 ? "page" : undefined;
          return (
            <li key={`${index} ${item.label}`} className={cn("flex min-h-11 items-center gap-x-1", current ? "min-w-0" : "shrink-0")}>
              {index > 0 ? <ChevronRight aria-hidden="true" className="size-4 shrink-0" /> : null}
              {item.href ? (
                <Link href={item.href} aria-current={current} className="flex min-h-11 items-center transition-colors duration-(--duration-micro) hover:text-accent-strong">
                  <span className="link-underline">{item.label}</span>
                </Link>
              ) : (
                <span aria-current={current} className="truncate text-foreground">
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
