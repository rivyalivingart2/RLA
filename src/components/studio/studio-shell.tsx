import Link from "next/link";
import type { Staff } from "@/lib/auth/session";
import { studioNav } from "@/lib/site-config";

/** Frame around every Studio page: sidebar on the left, page on the right. */
export function StudioShell({ staff, children }: { staff: Staff; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <aside className="w-56 shrink-0 border-r border-neutral-200 p-4">
        <p className="font-semibold">Studio</p>
        <p className="text-sm text-neutral-600">{staff.name}</p>
        <nav aria-label="Studio" className="mt-6 flex flex-col gap-2 text-sm">
          {studioNav.map((item) => (
            <Link key={item.href} href={item.href}>
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
