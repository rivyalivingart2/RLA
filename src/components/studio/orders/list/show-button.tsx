"use client";

import { LoaderCircle } from "lucide-react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

/** Sends the search above the orders. */
export function ShowButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="outline" aria-disabled={pending || undefined} aria-busy={pending || undefined}>
      {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
      Show
    </Button>
  );
}
