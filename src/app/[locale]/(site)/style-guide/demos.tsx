"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";

type DemoProps = {
  note: { title: string; body: string };
  categories: { name: string; href: string; count: number }[];
};

/** The two kinds of window above the page, each opened by a button. */
export function OverlayDemos({ note, categories }: DemoProps) {
  return (
    <div className="flex flex-wrap gap-4">
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="outline">Open a dialog</Button>
        </DialogTrigger>
        <DialogContent title={note.title} description={note.body} closeLabel="Close">
          <div className="flex justify-end">
            <DialogClose asChild>
              <Button>Understood</Button>
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog>
        <DialogTrigger asChild>
          <Button variant="outline">Open a side panel</Button>
        </DialogTrigger>
        <DialogContent placement="side" title="Categories" closeLabel="Close">
          <ul className="flex flex-col">
            {categories.map((category) => (
              <li key={category.href}>
                <DialogClose asChild>
                  <Link href={category.href} className="flex min-h-12 items-center justify-between gap-4 hover:text-accent-strong">
                    {category.name}
                    <span className="type-caption tabular-nums">{category.count}</span>
                  </Link>
                </DialogClose>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}
