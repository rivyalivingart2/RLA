import Link from "next/link";
import { StudioHeading } from "@/components/studio/studio-shell";
import { buttonVariants } from "@/components/ui/button";

/** Shown inside Studio, with its menu, at the address of something that is not there: a question that was deleted, an address copied wrongly. */
export default function NotInStudio() {
  return (
    <>
      <StudioHeading title="There is nothing at this address" note="It may have been deleted, or the address is not complete." />
      <Link href="/studio" className={buttonVariants({ variant: "outline" })}>
        Open the dashboard
      </Link>
    </>
  );
}
