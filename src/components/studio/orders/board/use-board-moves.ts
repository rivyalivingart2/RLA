"use client";

import { useMemo, useRef, useState } from "react";
import { usePageLeft } from "@/components/use-page-left";
import type { OrderStatus } from "@/db/schema";
import { orderStatusDisplay, reasonNeeded } from "@/features/orders/status";
import { loginEnded } from "@/lib/auth/constants";
import { sendMove, type AskedMove } from "../order/send-move";
import { arranged, stillGoing, type Card, type Column, type Move, type Moves } from "./board-doc";

/** What the board says about the last move. `offer` is the button or link that stands beside it. */
export type Note = { id: number; tone: "done" | "error"; code: string; text: string; offer: { kind: "show"; status: OrderStatus } | { kind: "open" } | { kind: "reload" } | { kind: "login" } | null };

/**
 * Moving the cards of the board. A move shows at once and is sent to the
 * server, which has the last word: a card whose move was not made goes to
 * where the order really is, and the note says why. Several cards can be on
 * their way at the same time, but each only once.
 */
export function useBoardMoves(columns: Column[]) {
  const [moves, setMoves] = useState<Moves>({});
  const [known, setKnown] = useState(columns);
  const [note, setNote] = useState<Note | null>(null);
  const count = useRef(0);
  /** The move the window for the reason is about. It stays while the window fades out, `asking` says whether it is open. */
  const [asked, setAsked] = useState<AskedMove | null>(null);
  const [asking, setAsking] = useState(false);
  /** What the open window said when no answer came: the order may have moved all the same, so closing the window cannot pass for "nothing happened". */
  const doubt = useRef<string | null>(null);
  /** The same for the answers that come in later. */
  const windowOpen = useRef(false);
  const openOrClose = (open: boolean) => {
    windowOpen.current = open;
    setAsking(open);
  };

  // The server sent new columns: they know of every move it has answered.
  if (known !== columns) {
    setKnown(columns);
    setMoves(stillGoing(moves));
  }

  const put = (code: string, move: Move) => setMoves((before) => ({ ...before, [code]: move }));
  const say = (next: Omit<Note, "id"> | null) => {
    count.current += 1;
    setNote(next && { ...next, id: count.current });
  };

  const openWindow = (move: AskedMove) => {
    put(move.orderCode, { to: move.to, now: "asking" });
    doubt.current = null;
    setAsked(move);
    openOrClose(true);
  };

  const keep = () => {
    if (!asked) return;
    put(asked.orderCode, { to: asked.from, now: "answered" });
    openOrClose(false);
    if (doubt.current) say({ tone: "error", code: asked.orderCode, text: doubt.current, offer: { kind: "reload" } });
    doubt.current = null;
  };
  // A window that stood open when the page was left must not stand there when the person comes back. What was said of the last move may not be true any more by then.
  usePageLeft(() => {
    if (asking) keep();
    setNote(null);
  });

  /** Sends a move. Answers with what the window for the reason has to say, or null when it may close. */
  const send = async (code: string, from: OrderStatus, to: OrderStatus, reason?: string): Promise<string | null> => {
    const inWindow = reason !== undefined;
    put(code, { to, now: "sending" });
    say(null);
    const answer = await sendMove({ orderCode: code, from, to, reason });
    if (!answer) return null;
    if (answer.ok) {
      put(code, { to: answer.status, now: "answered" });
      // Only its own window: another one may have been opened meanwhile.
      if (inWindow) openOrClose(false);
      if (to === "cancelled") say({ tone: "done", code, text: "is cancelled. It is in the list, not on the board.", offer: { kind: "open" } });
      else say({ tone: "done", code, text: `is in ${orderStatusDisplay[to].label} now.`, offer: { kind: "show", status: to } });
      return null;
    }
    // The page did not know that a reason is needed: somebody changed the order meanwhile. It is asked for now, unless a reason for another order is just being written.
    if ((answer.why === "reason" || answer.why === "approval") && !windowOpen.current) {
      const why = answer.why === "approval" ? "approval" : reasonNeeded(from, to);
      if (why) {
        openWindow({ orderCode: code, from, to, why, open: answer.open ?? [] });
        return null;
      }
    }
    if (answer.why === "moved" || answer.why === "gone") {
      // First the card goes to where the order is, then the note says so.
      put(code, { to: answer.why === "gone" ? null : (answer.status ?? from), now: "answered" });
      if (inWindow) openOrClose(false);
      say({ tone: "error", code, text: answer.error, offer: answer.why === "gone" ? null : { kind: "open" } });
      return null;
    }
    if (inWindow) {
      if (answer.why === "uncertain") doubt.current = answer.error;
      put(code, { to, now: "asking" });
      return answer.error;
    }
    put(code, { to: from, now: "answered" });
    say({ tone: "error", code, text: answer.error, offer: answer.error === loginEnded ? { kind: "login" } : answer.why === "uncertain" ? { kind: "reload" } : null });
    return null;
  };

  /** Starts a move. Answers whether a reason is asked for first. */
  const move = (card: Card, to: OrderStatus): boolean => {
    const why = reasonNeeded(card.status, to, card.open);
    if (why) openWindow({ orderCode: card.orderCode, from: card.status, to, why, open: card.open });
    else void send(card.orderCode, card.status, to);
    return why !== null;
  };

  return {
    /** The columns with the moves laid over them. */
    shown: useMemo(() => arranged(columns, moves), [columns, moves]),
    /** True while the move of this order is on its way. */
    isSending: (code: string) => moves[code]?.now === "sending",
    move,
    note,
    closeNote: () => setNote(null),
    /** What `ReasonWindow` needs. */
    reason: { asked, open: asking, onKeep: keep, onSend: (reason: string) => (asked ? send(asked.orderCode, asked.from, asked.to, reason) : Promise.resolve(null)) },
  };
}
