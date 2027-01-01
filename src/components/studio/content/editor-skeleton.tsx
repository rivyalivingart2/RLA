import { Skeleton } from "@/components/ui/notice";

/** Holds the place of an editor while its record is read. */
export function EditorSkeleton() {
  return (
    <div className="max-w-(--container-text)">
      <p role="status" className="sr-only">
        Loading the editor
      </p>
      <Skeleton className="h-5 w-48" />
      <Skeleton className="mt-4 h-9 w-full max-w-(--container-form)" />
      <Skeleton className="mt-6 h-24 w-full rounded-(--radius-card)" />
      <Skeleton className="mt-8 h-6 w-32" />
      <Skeleton className="mt-4 h-11 w-full" />
      <Skeleton className="mt-4 h-96 w-full" />
    </div>
  );
}
