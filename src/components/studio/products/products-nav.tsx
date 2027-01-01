import Link from "next/link";

const parts = [
  { key: "list", label: "Products", href: "/studio/products" },
  { key: "categories", label: "Collections and categories", href: "/studio/products/categories" },
] as const;

/** The two parts of the Products area of Studio, shown under the page heading, with the open one marked. */
export function ProductsNav({ current }: { current: "list" | "categories" }) {
  return (
    <nav aria-label="Parts of Products" className="flex flex-wrap gap-2">
      {parts.map((part) => (
        <Link
          key={part.key}
          href={part.href}
          aria-current={part.key === current ? "page" : undefined}
          className="flex min-h-11 shrink-0 items-center rounded-(--radius-button) border border-line px-4 transition-colors duration-(--duration-micro) hover:text-accent-strong aria-[current=page]:border-gold aria-[current=page]:text-accent-strong"
        >
          {part.label}
        </Link>
      ))}
    </nav>
  );
}
