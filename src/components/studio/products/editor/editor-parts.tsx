"use client";

import { Trash2 } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { counted } from "@/components/studio/format";
import { buttonVariants } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { jumpTo, parts, type PartKey } from "./editor-doc";

/* Small things the parts of the product editor share. */

/**
 * True for what a server action throws when the server answers by sending the
 * browser to another page, as it does once the login has ended. The page is
 * being left then; nothing failed on the way.
 */
export function sentElsewhere(error: unknown): boolean {
  try {
    unstable_rethrow(error);
    return false;
  } catch {
    return true;
  }
}

/**
 * The state of a window that opens over the page: whether it is open, the way
 * to open or close it, and a number to give the window as its `key`.
 *
 * Next keeps a page that was left alive, out of sight, and shows it again when
 * the person comes back. A window that was open then, or still fading out,
 * would be there again. So when the page is left the window is closed and the
 * number changes, which makes the page come back with a new, closed window.
 */
export function useWindow(): [open: boolean, setOpen: (open: boolean) => void, life: number] {
  const [open, setOpen] = useState(false);
  const [life, setLife] = useState(0);
  useLayoutEffect(
    () => () => {
      setOpen(false);
      setLife((before) => before + 1);
    },
    [],
  );
  return [open, setOpen, life];
}

/**
 * The same list for as long as its lines stay the same. The editor works out
 * what is missing at every letter typed, and nearly always finds what it found
 * before: a part that is handed this list is then not drawn again for nothing.
 */
export function useSameList(list: string[]): string[] {
  const [kept, setKept] = useState(list);
  if (kept === list || (kept.length === list.length && kept.every((line, index) => line === list[index]))) return kept;
  setKept(list);
  return list;
}

/** The look of a button in the editor, for a link that should look like one: the small size made 44 px tall, the least a finger presses. */
export const smallButton = (variant: "primary" | "outline" | "ghost" | "danger" = "outline") => cn(buttonVariants({ variant, size: "sm" }), "min-h-11");

/** One part of the editor: a heading the "On this page" list can jump to, a short note and the fields. */
export function Section({ id, title, note, children }: { id: string; title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t border-line py-8 first:border-t-0 first:pt-2">
      <h2 id={id} tabIndex={-1} className="type-studio-heading scroll-mt-4">
        {title}
      </h2>
      {note ? <div className="type-caption mt-1">{note}</div> : null}
      <div className="mt-5 flex flex-col gap-5">{children}</div>
    </section>
  );
}

/**
 * The list of the page's parts. It stands at the side on a wide screen and is
 * a row that scrolls sideways on a narrow one. A part with something still to
 * do before publishing shows how many.
 */
export function OnThisPage({ ids, missing, className }: { ids: Record<PartKey, string>; missing: Partial<Record<PartKey, number>>; className?: string }) {
  return (
    <nav aria-label="On this page" className={cn("min-w-0", className)}>
      <p className="mb-1 hidden px-2 text-(length:--text-small) font-semibold xl:block">On this page</p>
      <ul role="list" className="flex gap-1 overflow-x-auto p-1 xl:flex-col xl:overflow-visible xl:p-0">
        {parts.map((part) => {
          const count = missing[part.key] ?? 0;
          return (
            <li key={part.key} className="shrink-0">
              <a
                href={`#${ids[part.key]}`}
                onClick={(event) => {
                  event.preventDefault();
                  jumpTo(ids[part.key]);
                }}
                // `relative` keeps the words for screen readers inside the strip: without it they would widen the page on a phone.
                className="relative flex min-h-11 items-center gap-2 rounded-(--radius-button) px-2 text-muted transition-colors duration-(--duration-micro) hover:bg-surface hover:text-accent-strong"
              >
                {part.title}
                {count > 0 ? (
                  <span className="text-(length:--text-small) font-semibold text-warning">
                    <span aria-hidden="true">{count}</span>
                    <span className="sr-only">, {counted(count, "thing", "things")} to do before publishing</span>
                  </span>
                ) : null}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

type NumberFieldProps = {
  label: string;
  hint?: string;
  /** What is wrong, when the caller knows it in better words than "use a number from … to …". */
  error?: string;
  /** Null when the field is empty. */
  value: number | null;
  onChange: (value: number | null) => void;
  /** The range the server takes. A number outside it is pointed out, never changed for the person typing. */
  min?: number;
  max: number;
  /** A sign shown in front of the number, such as ₹. */
  sign?: string;
  className?: string;
};

/** A whole number, or nothing. Only digits can be typed; a pasted "₹ 1,50,000.00" becomes 150000. */
export function NumberField({ label, hint, error, value, onChange, min = 0, max, sign, className }: NumberFieldProps) {
  const digits = String(max).length;
  const outside = value !== null && (value < min || value > max) ? `Use a whole number from ${min.toLocaleString("en-IN")} to ${max.toLocaleString("en-IN")}.` : undefined;
  return (
    <Field label={label} hint={hint} error={error ?? outside} className={cn("sm:max-w-64", className)}>
      <div className="relative">
        {sign ? (
          <span aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted">
            {sign}
          </span>
        ) : null}
        <Input
          inputMode="numeric"
          autoComplete="off"
          value={value === null ? "" : String(value)}
          onChange={(event) => {
            const typed = event.target.value.split(".")[0].replace(/\D/g, "").slice(0, digits);
            onChange(typed === "" ? null : Number(typed));
          }}
          className={sign ? "pl-9" : undefined}
        />
      </div>
    </Field>
  );
}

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

/** A line of help, of warning or of what is wrong, inside a part. */
export function Hint({ tone = "quiet", children, className }: { tone?: "quiet" | "warning" | "error"; children: ReactNode; className?: string }) {
  return <p className={cn("text-(length:--text-small) leading-normal", { quiet: "text-muted", warning: "text-warning", error: "text-error" }[tone], className)}>{children}</p>;
}
