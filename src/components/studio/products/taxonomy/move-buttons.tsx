"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { MoveNote } from "./use-reorder";

const directions = [
  { by: -1, label: "Move up", icon: ArrowUp },
  { by: 1, label: "Move down", icon: ArrowDown },
] as const;

type MoveButtonsProps = {
  /** The id of the collection or category. The buttons' own ids are made from it. */
  id: string;
  /** Its name, read out with each button. */
  name: string;
  first: boolean;
  last: boolean;
  /** Arrows alone, for a row of a list. A screen reader still hears the words. */
  compact?: boolean;
  /** `button` is the id of the button pressed, so it can keep focus and its place when the item moves. */
  onMove: (by: -1 | 1, button: string) => void;
};

/**
 * Move up and Move down for one item of a list. At either end the button
 * stays in place and focusable, and is only marked as unavailable, so
 * keyboard focus is never lost by pressing it once too often.
 */
export function MoveButtons({ id, name, first, last, compact = false, onMove }: MoveButtonsProps) {
  return (
    <span className="flex shrink-0 gap-1">
      {directions.map(({ by, label, icon: Icon }) => {
        const button = `${by < 0 ? "up" : "down"}-${id}`;
        return (
          <Button
            key={by}
            id={button}
            variant="ghost"
            size="sm"
            className={cn("min-h-11 gap-2", compact ? "w-11 px-0" : "px-3")}
            aria-label={`${label}: ${name}`}
            aria-disabled={(by < 0 ? first : last) || undefined}
            title={compact ? label : undefined}
            onClick={() => onMove(by, button)}
          >
            <Icon aria-hidden="true" />
            <span className={compact ? "sr-only" : undefined}>{label}</span>
          </Button>
        );
      })}
    </span>
  );
}

/**
 * What the last move did, shown beside the item that moved. A screen reader
 * hears the same words from the list's status line, so this copy is hidden from it.
 */
export function MoveNoteLine({ note, className }: { note: MoveNote; className?: string }) {
  return (
    <span aria-hidden="true" className={cn(note.tone === "error" ? "text-error" : note.tone === "done" ? "text-success" : "text-muted", className)}>
      {note.text}
    </span>
  );
}
