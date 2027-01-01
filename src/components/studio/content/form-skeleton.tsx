import { Skeleton } from "@/components/ui/notice";

/** Holds the place of the form that starts an article or a question. */
export function FormSkeleton({ fields }: { fields: number }) {
  return (
    <div className="max-w-(--container-form)">
      <p role="status" className="sr-only">
        Loading the form
      </p>
      <div className="mb-1 flex min-h-11 items-center">
        <Skeleton className="h-4 w-40" />
      </div>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="mt-2 h-4 w-full" />
      <div className="mt-8 flex flex-col gap-6">
        {Array.from({ length: fields }, (_, index) => (
          <Skeleton key={index} className="h-16 w-full" />
        ))}
        <Skeleton className="h-12 w-36" />
      </div>
    </div>
  );
}
