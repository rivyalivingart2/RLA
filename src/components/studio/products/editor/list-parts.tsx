"use client";

import { Trash2 } from "lucide-react";
import { useRef, useState, type RefObject } from "react";
import { cn } from "@/lib/utils";

/* What the lists of the product editor share: taking an item out, and putting it back. */

/**
 * Remembers the last item removed from one of the editor's lists, so it can be
 * put back: nothing is saved until the draft is saved, and a slip of the
 * finger should not cost a question and all its choices.
 */
export function useRemoved<Item>() {
  const [removed, setRemoved] = useState<{ item: Item; index: number; name: string } | null>(null);
  /** The name of the item that was just put back, for the line that says so. */
  const [back, setBack] = useState("");
  const undoButton = useRef<HTMLButtonElement>(null);

  /** Call after taking the item out of the list. Keyboard focus, which went with the item, moves to "Put it back". */
  const remember = (item: Item, index: number, name: string) => {
    setRemoved({ item, index, name });
    setBack("");
    requestAnimationFrame(() => undoButton.current?.focus());
  };
  /** Hands the removed item back, for the caller to put in its list again. */
  const takeBack = () => {
    const last = removed;
    setRemoved(null);
    setBack(last?.name ?? "");
    return last;
  };
  return { removed, back, remember, takeBack, undoButton };
}

/** A list with an item put in at a place, or at the end when the list has become shorter than that. */
export const putIn = <Item,>(list: Item[], index: number, item: Item): Item[] => [...list.slice(0, index), item, ...list.slice(index)];

type RemovedNoteProps = { removed: { name: string } | null; back: string; onUndo: () => void; buttonRef: RefObject<HTMLButtonElement | null> };

/** The line under a list that says what was removed, with the button that puts it back. It is always there, so a screen reader hears it change. */
export function RemovedNote({ removed, back, onUndo, buttonRef }: RemovedNoteProps) {
  return (
    <p role="status" className={cn("flex flex-wrap items-center gap-x-2 text-(length:--text-small) text-muted", !removed && !back && "sr-only")}>
      {removed ? (
        <>
          <span className="wrap-anywhere">Removed {removed.name}.</span>
          <button type="button" ref={buttonRef} onClick={onUndo} className="min-h-11 rounded-(--radius-button) px-2 font-semibold text-accent-strong underline underline-offset-4">
            Put it back
          </button>
        </>
      ) : back ? (
        <span className="wrap-anywhere">Put back {back}.</span>
      ) : null}
    </p>
  );
}

/** The button that takes an item out of a list. */
export function RemoveButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Remove ${name}`}
      title="Remove"
      onClick={onClick}
      className="grid size-11 shrink-0 place-items-center rounded-(--radius-button) text-muted transition-colors duration-(--duration-micro) hover:bg-surface-raised hover:text-error"
    >
      <Trash2 aria-hidden="true" className="size-5" />
    </button>
  );
}
