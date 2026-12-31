"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";

type MobileMenuProps = {
  links: { href: string; label: string }[];
  labels: { menu: string; close: string; main: string };
  /** The language links, shown under the page links. */
  children: ReactNode;
};

/** The phone menu: a button in the header that opens the page links in a panel from the right. */
export function MobileMenu({ links, labels, children }: MobileMenuProps) {
  return (
    <Dialog>
      <DialogTrigger
        aria-label={labels.menu}
        className="-mr-3 grid size-12 place-items-center rounded-(--radius-button) text-foreground transition-colors duration-(--duration-micro) hover:text-accent-strong lg:hidden"
      >
        <Menu className="size-6" aria-hidden="true" />
      </DialogTrigger>
      <DialogContent placement="side" title={labels.menu} hideTitle closeLabel={labels.close}>
        <nav aria-label={labels.main} className="flex flex-col">
          {links.map((link) => (
            <DialogClose asChild key={link.href}>
              <Link href={link.href} className="type-h2 flex min-h-14 items-center py-2 hover:text-accent-strong">
                {link.label}
              </Link>
            </DialogClose>
          ))}
        </nav>
        <div className="mt-8">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
