import Link from "next/link";

const parts = [
  { key: "pages", label: "Pages", href: "/studio/pages" },
  { key: "home", label: "Home page", href: "/studio/pages/home" },
  { key: "journal", label: "Journal", href: "/studio/pages/journal" },
  { key: "questions", label: "Questions", href: "/studio/pages/questions" },
] as const;

/** The four parts of the Content area of Studio, shown under the page heading, with the open one marked. */
export function ContentNav({ current }: { current: (typeof parts)[number]["key"] }) {
  return (
    <nav aria-label="Parts of Content" className="flex flex-wrap gap-2">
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
