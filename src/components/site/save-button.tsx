"use client";

import { Heart } from "lucide-react";
import { toggleSaved, useSaved } from "@/features/saved/store";
import { cn } from "@/lib/utils";

type SaveButtonProps = {
  productId: string;
  /** "Save River Channel" and "Remove River Channel from saved", for screen readers. */
  labels: { save: string; unsave: string };
  className?: string;
};

/** The heart on a piece: keeps it in the visitor's own browser, on the Saved page. */
export function SaveButton({ productId, labels, className }: SaveButtonProps) {
  const saved = useSaved().includes(productId);
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? labels.unsave : labels.save}
      onClick={() => toggleSaved(productId)}
      className={cn(
        "grid size-12 place-items-center rounded-full bg-scrim text-foreground backdrop-blur-sm transition-[color,scale] duration-(--duration-micro) hover:text-accent-strong active:scale-90",
        saved && "text-accent-strong",
        className,
      )}
    >
      <Heart className="size-5" fill={saved ? "currentColor" : "none"} aria-hidden="true" />
    </button>
  );
}
