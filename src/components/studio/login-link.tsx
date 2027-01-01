import { cn } from "@/lib/utils";

/** Stands under the words that the login has ended (`loginEnded`). Logging in again happens in a tab of its own, so the page with the unsaved work stays as it is. */
export function LoginLink({ className }: { className?: string }) {
  return (
    <a href="/studio" target="_blank" rel="noopener" className={cn("flex min-h-11 w-fit items-center text-accent-strong underline underline-offset-4", className)}>
      Open Studio in a new tab
    </a>
  );
}
