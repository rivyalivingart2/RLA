import Link from "next/link";
import { Breadcrumbs } from "@/components/studio/breadcrumbs";
import { StudioHeading } from "@/components/studio/studio-shell";
import { buttonVariants } from "@/components/ui/button";

/** Shown at the address of an item that is not in the library: it was deleted, or the address was copied wrongly. */
export function ItemMissing() {
  return (
    <>
      <Breadcrumbs items={[{ label: "Photos and videos", href: "/studio/media" }, { label: "Not found" }]} />
      <StudioHeading title="This is not in the library" note="It may have been deleted, or the address is not complete." />
      <Link href="/studio/media" className={buttonVariants({ variant: "outline" })}>
        Open the library
      </Link>
    </>
  );
}
