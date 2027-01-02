"use client";

import { useEffect, useId, useRef, useSyncExternalStore, type RefObject } from "react";
import { focusIsLost } from "@/components/studio/confirm-dialog";
import { usePageLeft } from "@/components/use-page-left";

/*
 * What was changed last on the page of an order. It stands under the part it
 * belongs to, and the parts keep it in one place: what an earlier part said
 * ("Recorded: spelling") may not be true any more once another one speaks.
 */
type Said = { id: number; part: string; text: string };
let last: Said | null = null;
/** The last change after which the keyboard was helped on. */
let helped = 0;
let count = 0;
const listeners = new Set<() => void>();
const set = (next: Said | null) => {
  last = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/**
 * For one part of the page: what it has to say, a way to say it, and the ref
 * of its heading. A change may take the very button away that was pressed
 * ("Record an approval", once all is approved): the keyboard then goes on from
 * the heading.
 */
export function usePartSaid(): { said: { id: number; text: string } | null; say: (text: string) => void; heading: RefObject<HTMLHeadingElement | null> } {
  const part = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const now = useSyncExternalStore(subscribe, () => last, () => null);
  const said = now?.part === part ? now : null;

  // After every drawing: the page with the change in it comes a moment after the answer.
  useEffect(() => {
    if (!said || said.id === helped || !focusIsLost()) return;
    helped = said.id;
    heading.current?.focus({ preventScroll: true });
  });
  // Old news when the person comes back to the page.
  usePageLeft(() => {
    if (last?.part === part) set(null);
  });

  return { said, say: (text) => set(text ? { id: ++count, part, text } : null), heading };
}
