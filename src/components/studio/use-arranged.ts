"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import type { ActionState } from "@/features/staff/actions";

/** What the list says about the last thing that was done. */
export type Said = { tone: "quiet" | "done" | "error"; text: string };
/** The same with a number that changes at every message, so that the same words are announced again. */
export type SaidNow = Said & { id: number };

/** Keeps the last message. Draw it with `<SaidLine>`. */
export function useSaid(): [said: SaidNow, say: (next: Said) => void] {
  const [said, setSaid] = useState<SaidNow>({ id: 0, tone: "quiet", text: "" });
  return [said, (next) => setSaid((before) => ({ ...next, id: before.id + 1 }))];
}

/** The items in the order the keys give, each as it is now. */
const inOrder = <Item extends { key: string }>(items: Item[], keys: string[]) => [...items].sort((a, b) => keys.indexOf(a.key) - keys.indexOf(b.key));

/**
 * A list that is put in order on the screen and saved at once: `save` sends
 * the keys, first to last, to a server action. The new order shows straight
 * away; if the server refuses it, the list goes back to the order it has
 * there. Moves made while an order is on its way are sent after it, all in
 * one, because only the last order counts.
 */
export function useArranged<Item extends { key: string }>(items: Item[], save: (order: string[]) => Promise<ActionState>, say: (said: Said) => void) {
  const [shown, show] = useOptimistic(items, inOrder<Item>);
  const [, startSaving] = useTransition();
  /** The order asked for last, and the sending that the next one waits for. */
  const last = useRef<string[]>([]);
  const sending = useRef<Promise<unknown>>(Promise.resolve());

  const arrange = (next: string[]) => {
    last.current = next;
    say({ tone: "quiet", text: "Saving the order…" });
    startSaving(async () => {
      show(next);
      const mine = sending.current.then(async () => {
        if (last.current !== next) return;
        let answer: ActionState;
        try {
          answer = await save(next);
        } catch (error) {
          // The person's access has changed, and the browser is on its way to another page.
          answer = sentElsewhere(error) ? {} : { error: "The order was not saved. Check your connection and try again." };
        }
        if (last.current === next) say(answer.error ? { tone: "error", text: answer.error } : { tone: "done", text: answer.done ?? "" });
      });
      sending.current = mine;
      await mine;
    });
  };
  return { shown, arrange };
}

/** One action at a time for one of several rows: `doing` is the key of the row whose button waits for the server. */
export function useRowAction(say: (said: Said) => void) {
  const [doing, setDoing] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const run = (key: string, task: () => Promise<ActionState>) => {
    if (busy) return;
    setDoing(key);
    say({ tone: "quiet", text: "" });
    start(async () => {
      let answer: ActionState;
      try {
        answer = await task();
      } catch (error) {
        answer = sentElsewhere(error) ? {} : { error: "That did not go through. Check your connection and try again." };
      }
      say(answer.error ? { tone: "error", text: answer.error } : { tone: "done", text: answer.done ?? "" });
    });
  };
  return { doing: busy ? doing : null, run };
}
