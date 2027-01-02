import type { ApprovalItem, OrderStatus } from "@/db/schema";
import { orderSteps, reasonNeeded } from "@/features/orders/status";
import type { BoardCard, BoardColumn } from "@/features/orders/studio";
import { todayInIndia } from "@/lib/today";
import { neededWords, shortDay, type Needed } from "../list/words";

/*
 * What the board shows while a move is on its way. The server's columns are
 * never changed here: a move is laid over them until the server has answered
 * and the page has the new ones.
 */

export type Step = BoardColumn["status"];
/** A card with its dates in words. `needed` is how an open order says it, `delivered` is for the column of delivered orders: "Delivered 28 Dec". */
export type Card = Omit<BoardCard, "mark" | "closedAt"> & { needed: Needed; delivered: string };
export type Column = { status: Step; cards: Card[]; total: number };

/** The columns as the page hands them to the browser. `today` is the date in India. */
export const withWords = (columns: BoardColumn[], today: string): Column[] =>
  columns.map((column) => ({
    ...column,
    cards: column.cards.map(({ mark: _mark, closedAt, ...card }) => {
      void _mark;
      const day = closedAt ? todayInIndia(closedAt) : today;
      // An open card says "Delivered today" from the moment it is put into that column. The column holds the last 30 days, so nobody has to be told the year.
      return { ...card, needed: neededWords({ status: "new", neededBy: card.neededBy }, today), delivered: `Delivered ${day === today ? "today" : shortDay(day, day)}` };
    }),
  }));

/**
 * One card that stands somewhere else than in the server's columns.
 * - `to`: the status it shows now. Null when the order is not there any more.
 * - `asking`: the window for the reason is open
 * - `sending`: the move is on its way, and the card cannot be moved again
 * - `answered`: this is where the server said the order is
 */
export type Move = { to: OrderStatus | null; now: "asking" | "sending" | "answered" };
export type Moves = Readonly<Record<string, Move>>;

/** When new columns come from the server they know of every move that was answered. What is still going on stays. */
export function stillGoing(moves: Moves): Moves {
  return Object.fromEntries(Object.entries(moves).filter(([, move]) => move.now !== "answered"));
}

/** Where a card belongs among others: what is needed first on top, without a date at the end. */
function placed(cards: Card[], card: Card): Card[] {
  const day = card.neededBy;
  const at = day === null ? -1 : cards.findIndex((other) => other.neededBy === null || other.neededBy > day);
  return at < 0 ? [...cards, card] : [...cards.slice(0, at), card, ...cards.slice(at)];
}

/** The columns with the moves laid over them. A card that is cancelled or gone leaves the board. */
export function arranged(columns: Column[], moves: Moves): Column[] {
  let next = columns;
  for (const [code, { to }] of Object.entries(moves)) {
    const from = next.find((column) => column.cards.some((card) => card.orderCode === code));
    const card = from?.cards.find((one) => one.orderCode === code);
    if (!from || !card || from.status === to) continue;
    next = next.map((column) => {
      if (column === from) return { ...column, cards: column.cards.filter((one) => one !== card), total: column.total - 1 };
      if (column.status !== to) return column;
      const moved = { ...card, status: to };
      // The latest delivered order stands on top of its column.
      return { ...column, cards: to === "delivered" ? [moved, ...column.cards] : placed(column.cards, moved), total: column.total + 1 };
    });
  }
  return next;
}

/** The card with this order ID, with the column it stands in. */
export function findCard(columns: Column[], code: string): { card: Card; index: number } | undefined {
  for (const [index, column] of columns.entries()) {
    const card = column.cards.find((one) => one.orderCode === code);
    if (card) return { card, index };
  }
  return undefined;
}

/** The card that takes the keyboard when this one leaves its column: the next one, or else the one above it. */
export function neighbour(column: Column, code: string): string | null {
  const at = column.cards.findIndex((card) => card.orderCode === code);
  return (column.cards[at + 1] ?? column.cards[at - 1])?.orderCode ?? null;
}

/** The moves a card can make without dragging: the other steps in their order, and cancelling. `why` is set for one that asks for a written reason. */
export function movesOf(card: { status: OrderStatus; open: readonly ApprovalItem[] }): { to: OrderStatus; why: ReturnType<typeof reasonNeeded> }[] {
  return [...orderSteps, "cancelled" as const].filter((to) => to !== card.status).map((to) => ({ to, why: reasonNeeded(card.status, to, card.open) }));
}
