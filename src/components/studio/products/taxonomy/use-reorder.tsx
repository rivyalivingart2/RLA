"use client";

import { useEffect, useLayoutEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { focusIsLost } from "@/components/studio/confirm-dialog";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import type { ActionState } from "@/features/staff/actions";

/** What the screen says about the last move. `about` is the id of the item that moved, when it is still in the list. */
export type MoveNote = { about?: string; tone: "quiet" | "done" | "error"; text: string };

/**
 * The element that keeps keyboard focus while the list changes. For a pressed
 * Move button, `top` is where it was on the screen when it was pressed, so
 * that it can be kept there too, and `page` is how far down the page was
 * scrolled once that was done. `top` is null when there is no such place.
 */
type Held = { element: string; top: number | null; page?: number };

/** The items in the order the ids give. An item the ids do not name stays at the end. */
function inOrder<Item extends { id: string }>(items: Item[], ids: string[]): Item[] {
  const place = (item: Item) => (ids.includes(item.id) ? ids.indexOf(item.id) : ids.length);
  return [...items].sort((a, b) => place(a) - place(b));
}

/**
 * A list put in order with Move up and Move down. The new order shows at once
 * and is saved at once; if the server refuses it, the list goes back to the
 * saved order and the note says why.
 *
 * `save` is given every id, first to last. `nameOf` names an item in the notes.
 */
export function useReorder<Item extends { id: string }>(items: Item[], nameOf: (item: Item) => string, save: (ids: string[]) => Promise<ActionState>) {
  const [shown, show] = useOptimistic(items, inOrder<Item>);
  const [note, setNote] = useState<MoveNote>({ tone: "quiet", text: "" });
  const [saving, startSaving] = useTransition();
  const held = useRef<Held | null>(null);
  const order = shown.map((item) => item.id).join(" ");

  // A row that changes place takes its buttons with it, and in most browsers drops keyboard focus on the way.
  // Give focus back, and keep the pressed button where it was on the screen, so pressing it again goes on moving
  // the same item. If the server refuses the move the row goes back, and so does the page, unless it has been
  // scrolled by hand in the meantime.
  //
  // This measures as soon as the rows are in their new order, so nothing about a row's size may depend on its
  // place in the list (no first or last spacing). For a reader who asks for reduced motion, `src/styles/motion.css`
  // gives every change of style a transition of a hundredth of a millisecond, so such a change would land a
  // frame or two after the measuring, and the button would drift.
  useLayoutEffect(() => {
    const hold = held.current;
    const element = hold ? document.getElementById(hold.element) : null;
    if (!hold || !element) return;
    if (hold.top === null) {
      if (focusIsLost()) element.focus();
      return;
    }
    if (focusIsLost()) element.focus({ preventScroll: true });
    if (hold.page !== undefined && Math.abs(window.scrollY - hold.page) > 1) return;
    window.scrollBy({ top: element.getBoundingClientRect().top - hold.top, behavior: "instant" });
    hold.page = window.scrollY;
  }, [order]);
  // Once the server has answered and the list has settled, nothing is held any more.
  useEffect(() => {
    if (!saving) held.current = null;
  }, [saving, order]);

  /** Moves an item one place up (-1) or down (1). `button` is the id of the button that was pressed. */
  const move = (id: string, by: -1 | 1, button: string) => {
    const ids = shown.map((item) => item.id);
    const from = ids.indexOf(id);
    const item = shown[from];
    if (!item) return;
    const to = from + by;
    if (to < 0 || to >= ids.length) {
      setNote({ about: id, tone: "quiet", text: `${nameOf(item)} is already ${by < 0 ? "first" : "last"}.` });
      return;
    }
    const next = [...ids];
    next.splice(to, 0, ...next.splice(from, 1));
    held.current = { element: button, top: document.getElementById(button)?.getBoundingClientRect().top ?? null };
    setNote({ about: id, tone: "quiet", text: `${nameOf(item)} moved ${by < 0 ? "up" : "down"}: now ${to + 1} of ${ids.length}.` });
    startSaving(async () => {
      show(next);
      let answer: ActionState;
      try {
        answer = (await save(next)) ?? {};
      } catch (error) {
        // The person's access has changed, and the browser is on its way to another page. The move was not saved.
        if (sentElsewhere(error)) return setNote({ tone: "quiet", text: "" });
        answer = { error: "That could not be saved. Please try again." };
      }
      setNote(answer.error ? { about: id, tone: "error", text: `${answer.error} The order is as it was.` } : { about: id, tone: "done", text: answer.done ?? "Order saved." });
    });
  };

  /** For an item that has just left the list: says so, and puts keyboard focus on `element` once the item is gone. */
  const tell = (text: string, element: string) => {
    held.current = { element, top: null };
    setNote({ tone: "done", text });
    if (focusIsLost()) document.getElementById(element)?.focus();
  };

  return { shown, note, move, tell };
}
