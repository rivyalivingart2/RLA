import { StudioHeading } from "@/components/studio/studio-shell";
import { Skeleton } from "@/components/ui/notice";

/**
 * Holds the place of the Collections and categories screen while the
 * collections are read. The heading needs no data, so it is there from the
 * start; quiet blocks stand in for the rest.
 */
export function TaxonomySkeleton({ title }: { title: string }) {
  return (
    <div>
      <StudioHeading title={title} />
      <p role="status" className="sr-only">
        Loading the collections and categories
      </p>
      <div className="flex gap-2">
        <Skeleton className="h-11 w-24" />
        <Skeleton className="h-11 w-52" />
      </div>
      {[0, 1, 2].map((collection) => (
        <div key={collection} className="mt-8">
          <Skeleton className="h-6 w-56 max-w-full" />
          <Skeleton className="mt-4 h-28 w-full" />
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="mt-3 h-11 w-full" />
          ))}
        </div>
      ))}
    </div>
  );
}
