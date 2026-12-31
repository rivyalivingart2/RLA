import Link from "next/link";
import { Button } from "@/components/ui/button";
import { logOutAction } from "@/features/staff/actions";
import type { Staff } from "@/lib/auth/session";
import { studioNav } from "@/lib/site-config";

/** Frame around every Studio page: the menu at the side (across the top on a phone), the page beside it. */
export function StudioShell({ staff, children }: { staff: Staff; children: React.ReactNode }) {
  const links = studioNav.filter((item) => !item.ownerOnly || staff.role === "owner");
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="shrink-0 border-b border-line bg-surface/40 lg:w-60 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-4 px-4 pt-4 lg:block">
          <div>
            <p className="font-semibold">Rivya Living Art Studio</p>
            <p className="text-(length:--text-small) text-muted">
              {staff.name}, {staff.role}
            </p>
          </div>
          <form action={logOutAction} className="lg:mt-3">
            <Button type="submit" variant="outline" size="sm">
              Log out
            </Button>
          </form>
        </div>
        <nav aria-label="Studio" className="flex gap-1 overflow-x-auto px-2 py-3 lg:mt-2 lg:flex-col lg:overflow-visible">
          {links.map((item) => (
            <Link key={item.href} href={item.href} className="flex min-h-11 shrink-0 items-center rounded-(--radius-button) px-3 transition-colors duration-(--duration-micro) hover:bg-surface hover:text-accent-strong">
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:py-10">{children}</main>
    </div>
  );
}

/** The heading block of a Studio page. */
export function StudioHeading({ title, note, children }: { title: string; note?: string; children?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="type-h3">{title}</h1>
        {note ? <p className="mt-1 max-w-(--container-text) text-(length:--text-small) text-muted">{note}</p> : null}
      </div>
      {children}
    </header>
  );
}
