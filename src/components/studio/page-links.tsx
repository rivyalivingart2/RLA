import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** "Page 2 of 3" under a list that stands newest first, with the ways to the pages beside it. Nothing for a list that has one page. `label` names the list for a screen reader, `hrefFor` gives the address of a page. */
export function PageLinks({ label, page, pages, hrefFor }: { label: string; page: number; pages: number; hrefFor: (page: number) => string }) {
  if (pages < 2) return null;
  const quiet = cn(buttonVariants({ variant: "ghost", size: "sm" }), "min-h-11");
  return (
    <nav aria-label={label} className="mt-4 flex flex-wrap items-center gap-2">
      <p className="mr-2 text-muted">
        Page {page} of {pages}
      </p>
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} className={quiet}>
          Newer
        </Link>
      ) : null}
      {page < pages ? (
        <Link href={hrefFor(page + 1)} className={quiet}>
          Older
        </Link>
      ) : null}
    </nav>
  );
}
