"use client";

import { closestCenter, DndContext, DragOverlay, MouseSensor, pointerWithin, rectIntersection, TouchSensor, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent, type DragOverEvent, type DragStartEvent } from "@dnd-kit/core";
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { focusIsLost } from "@/components/studio/confirm-dialog";
import { counted } from "@/components/studio/format";
import { StatusLabel } from "@/components/ui/notice";
import { usePageLeft } from "@/components/use-page-left";
import type { OrderStatus } from "@/db/schema";
import { orderStatusDisplay, orderSteps } from "@/features/orders/status";
import { cn } from "@/lib/utils";
import { ordersHref } from "../list/address";
import { ReasonWindow } from "../order/reason-window";
import { BoardCard, CarriedCard } from "./board-card";
import { findCard, neighbour, type Card, type Column, type Step } from "./board-doc";
import { ColumnLinks } from "./column-links";
import { MoveNote } from "./move-note";
import { useBoardMoves, type Note } from "./use-board-moves";

const instructions = "To pick up this order, press Space or Enter. Choose the column with the Left and Right arrow keys, then press Space or Enter again to put it down, or Escape to leave it where it was. The button Move to does the same.";
const nameOf = (status: OrderStatus) => orderStatusDisplay[status].label;
const placeOf = (index: number) => `column ${index + 1} of ${orderSteps.length}`;

/** The column under the finger or the mouse. Between two columns it is the one the card covers most, and beside the board there is none. */
const columnUnder: CollisionDetection = (args) => {
  const under = pointerWithin(args);
  if (under.length > 0) return under;
  return rectIntersection(args).length > 0 ? closestCenter(args) : [];
};

/** Animated, unless the person asked for less motion. */
const gently = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

/** Near an edge the board scrolls on, slowly enough to let go over the next column of a phone. */
const slowly = { threshold: { x: 0.15, y: 0.15 }, acceleration: 4 };

/** The order the keyboard carries: the column it is over, and how far down its copy is drawn there. */
type Lifted = { code: string; from: number; at: number; top: number };
/**
 * Where the keyboard goes once the cards have taken their new places.
 * - `handle`: with the card, to its handle
 * - `menu`: on through the column it worked in. As long as the card stands
 *   there, to its own button, else to that of `next`, or to the heading of a
 *   column that has no card left.
 * `afterWindow`: a reason is asked for first, so this waits for the window.
 */
type Goal = { button: "handle" | "menu"; code: string; next?: string | null; column: number; afterWindow: boolean };

/**
 * The orders as a board, one column for each step. A card goes to another
 * column by mouse, by finger, by keyboard, or with its button "Move to". The
 * columns are the only targets: what is needed first always stands on top, so
 * there is nothing to put in order inside a column.
 */
export function Board({ columns, sealed }: { columns: Column[]; /** The search that is on, as it stands in the address, for the way to the list. */ sealed: string }) {
  const id = useId();
  const { shown, isSending, move, note, closeNote, reason } = useBoardMoves(columns);
  const [dragged, setDragged] = useState<Card | null>(null);
  const [lit, setLit] = useState<number | null>(null);
  const [lifted, setLifted] = useState<Lifted | null>(null);
  const [inView, setInView] = useState<readonly number[]>([0]);
  const [said, setSaid] = useState({ count: 0, text: "" });
  const root = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const goal = useRef<Goal | null>(null);
  /** The card the keyboard put down last, until its move is answered. */
  const putDownLast = useRef<{ code: string; column: number } | null>(null);
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { distance: 4 } }));

  const say = (text: string) => setSaid((before) => ({ count: before.count + 1, text }));
  const headingId = (status: Step) => `${id}-${status}`;
  const headingOf = (index: number) => document.getElementById(headingId(shown[index].status));

  /** Brings a column into the strip, without moving the page. */
  const scrollTo = (index: number) => {
    const column = strip.current?.children[index];
    if (!strip.current || !(column instanceof HTMLElement)) return;
    const { left, right } = column.getBoundingClientRect();
    const frame = strip.current.getBoundingClientRect();
    if (left >= frame.left && right <= frame.right) return;
    strip.current.scrollTo({ left: column.offsetLeft - strip.current.offsetLeft, behavior: gently() });
  };

  const reach = ({ button, code, next, column }: Goal) => {
    goal.current = null;
    const stays = button === "handle" || findCard(shown, code)?.index === column;
    const card = stays ? code : next;
    const find = (name: string) => (card ? root.current?.querySelector<HTMLElement>(`[data-${name}="${card}"]`) : null);
    // A card that is on its way has no menu just now.
    (find(button) ?? find("handle") ?? headingOf(column))?.focus();
  };
  // After every drawing, because a card that changes its column takes the button that was pressed with it.
  useLayoutEffect(() => {
    if (goal.current && !goal.current.afterWindow) return reach(goal.current);
    const last = putDownLast.current;
    if (!last || isSending(last.code) || reason.open) return;
    // Its move is answered. When it was refused, the card is drawn anew in another column and its handle has lost the keyboard.
    putDownLast.current = null;
    if (focusIsLost()) reach({ button: "handle", afterWindow: false, ...last });
  });
  const onWindowClosed = () => {
    const { asked } = reason;
    if (goal.current) reach(goal.current);
    else if (asked) reach({ button: "menu", code: asked.orderCode, column: shown.findIndex((column) => column.status === asked.from), afterWindow: false });
  };

  /* ---- With the keyboard ---- */

  const carried = lifted ? findCard(shown, lifted.code) : undefined;
  const leaveIt = () => {
    if (!lifted) return;
    setLifted(null);
    say(`Moving cancelled. It is back in ${nameOf(shown[lifted.from].status)}.`);
  };
  usePageLeft(() => {
    putDownLast.current = null;
    setLifted(null);
    setSaid({ count: 0, text: "" });
  });

  const onHandleKey = (card: Card, index: number, event: KeyboardEvent<HTMLButtonElement>) => {
    const press = event.key === " " || event.key === "Enter";
    if (!lifted) {
      if (!press) return;
      event.preventDefault();
      if (event.repeat || isSending(card.orderCode)) return;
      const place = event.currentTarget.closest<HTMLElement>("[data-card]");
      setLifted({ code: card.orderCode, from: index, at: index, top: place?.offsetTop ?? 0 });
      say(`${card.orderCode}, ${card.productName}, picked up in ${nameOf(card.status)}, ${placeOf(index)}.`);
      return;
    }
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (event.key === "Escape") leaveIt();
    else if (press) {
      if (!event.repeat) putDown(card, index, lifted.at);
    } else if (step !== 0) {
      const at = lifted.at + step;
      if (at < 0 || at >= shown.length) say(`${nameOf(shown[lifted.at].status)} is the ${step > 0 ? "last" : "first"} column.`);
      else {
        setLifted({ ...lifted, at });
        scrollTo(at);
        say(`Over ${nameOf(shown[at].status)}, ${placeOf(at)}, ${at === lifted.from ? "where it was" : counted(shown[at].total, "order", "orders")}.`);
      }
    } else if (event.key === "Tab") return;
    event.preventDefault();
  };

  const putDown = (card: Card, from: number, to: number) => {
    setLifted(null);
    const name = nameOf(shown[to].status);
    if (from === to) return say(`Put down in ${name}, where it was.`);
    say(`Put down in ${name}.`);
    const afterWindow = move(card, shown[to].status);
    goal.current = { button: "handle", code: card.orderCode, column: to, afterWindow };
    putDownLast.current = { code: card.orderCode, column: to };
  };

  /* ---- With the mouse or a finger ---- */

  const onDragStart = ({ active }: DragStartEvent) => {
    const found = findCard(shown, String(active.id));
    if (!found) return;
    setLifted(null);
    setDragged(found.card);
    setLit(found.index);
  };
  const indexOf = (over: DragOverEvent["over"]) => (over ? shown.findIndex((column) => column.status === over.id) : -1);
  const onDragEnd = ({ over }: DragEndEvent) => {
    const to = indexOf(over);
    const found = dragged && findCard(shown, dragged.orderCode);
    setDragged(null);
    setLit(null);
    if (!found || to < 0 || to === found.index) return;
    move(found.card, shown[to].status);
  };

  /* ---- With the button "Move to" ---- */

  const onMenu = (card: Card, index: number, to: OrderStatus) => {
    const afterWindow = move(card, to);
    goal.current = { button: "menu", code: card.orderCode, next: neighbour(shown[index], card.orderCode), column: index, afterWindow };
    if (!afterWindow) say(`Moving ${card.orderCode} to ${nameOf(to)}.`);
  };

  const onShow = ({ code }: Note) => {
    const found = findCard(shown, code);
    if (!found) return;
    scrollTo(found.index);
    const place = root.current?.querySelector<HTMLElement>(`[data-card="${code}"]`);
    place?.scrollIntoView({ block: "nearest", inline: "nearest" });
    place?.querySelector("a")?.focus({ preventScroll: true });
  };

  // Which columns stand in view, for the links above the strip: each of which at least half can be seen.
  useEffect(() => {
    const row = strip.current;
    if (!row) return;
    const look = () => {
      const frame = row.getBoundingClientRect();
      const found = [...row.children].flatMap((column, index) => {
        const { left, right, width } = column.getBoundingClientRect();
        return Math.min(right, frame.right) - Math.max(left, frame.left) >= width / 2 ? [index] : [];
      });
      setInView((before) => (before.join() === found.join() ? before : found));
    };
    row.addEventListener("scroll", look, { passive: true });
    // It also looks once at the start.
    const watcher = new ResizeObserver(look);
    watcher.observe(row);
    return () => {
      row.removeEventListener("scroll", look);
      watcher.disconnect();
    };
  }, []);

  // A move that was not made puts its card back, and everything under it goes down: what has the keyboard must not end behind the note that says so.
  useEffect(() => {
    const at = document.activeElement;
    if (note && at instanceof HTMLElement && strip.current?.contains(at)) at.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [note]);

  /** The column a card is over just now. */
  const over = lifted ? lifted.at : lit;

  return (
    <div ref={root} role="group" aria-label="Orders by status" tabIndex={-1} className="outline-none">
      <ColumnLinks
        columns={shown}
        inView={inView}
        over={over}
        idOf={headingId}
        onGo={(index) => {
          scrollTo(index);
          // The names stay in view far down the page, where a short column would show nothing.
          if (strip.current && strip.current.getBoundingClientRect().top < 0) strip.current.scrollIntoView({ block: "start", behavior: gently() });
          headingOf(index)?.focus({ preventScroll: true });
        }}
      />
      <DndContext
        id={id}
        sensors={sensors}
        collisionDetection={columnUnder}
        autoScroll={slowly}
        accessibility={{ announcements: silent, screenReaderInstructions: { draggable: instructions } }}
        onDragStart={onDragStart}
        onDragOver={(event) => {
          const at = indexOf(event.over);
          // Beside the board there is no column under it.
          setLit(at < 0 ? null : at);
        }}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setDragged(null);
          setLit(null);
        }}
      >
        {/* A little wider than the columns, so that the focus ring at its edges is not cut off. */}
        <div
          ref={strip}
          className={cn(
            "-mx-1 mt-3 grid auto-cols-[calc(100%-2rem)] grid-flow-col gap-3 overflow-x-auto px-1 pb-2 scroll-px-1 sm:mt-4 sm:auto-cols-[17rem]",
            // All five fit: nothing scrolls sideways here, so the heading of each column can stay at the top of the screen.
            "2xl:auto-cols-[minmax(0,1fr)] 2xl:overflow-visible",
            // Whatever the browser scrolls into view stops under the names of the columns, and above the note about the last move, not behind them.
            "scroll-mt-18 [&_:is(a,button,li)]:scroll-mt-18 [&_:is(a,button,li)]:scroll-mb-52 sm:[&_:is(a,button,li)]:scroll-mb-36",
            !dragged && !lifted && "snap-x snap-proximity",
          )}
        >
          {shown.map((column, index) => (
            <BoardColumnView
              key={column.status}
              column={column}
              headingId={headingId(column.status)}
              lit={lifted ? lifted.at === index && lifted.from !== index : lit === index}
              sealed={sealed}
              carried={lifted && carried && lifted.at === index && lifted.from !== index ? <CarriedCard card={carried.card} to={nameOf(column.status)} /> : null}
              carriedTop={lifted?.top}
            >
              {column.cards.map((card) => (
                <BoardCard
                  key={card.orderCode}
                  card={card}
                  sending={isSending(card.orderCode)}
                  lifted={lifted?.code === card.orderCode}
                  onHandleKey={(event) => onHandleKey(card, index, event)}
                  onHandleBlur={leaveIt}
                  onMove={(to) => onMenu(card, index, to)}
                />
              ))}
            </BoardColumnView>
          ))}
        </div>
        <DragOverlay dropAnimation={null} style={{ zIndex: "var(--z-floating)" }}>
          {dragged ? <CarriedCard card={dragged} to={lit !== null && shown[lit].status !== dragged.status ? nameOf(shown[lit].status) : undefined} /> : null}
        </DragOverlay>
      </DndContext>
      <MoveNote
        note={note}
        onShow={onShow}
        onClose={() => {
          closeNote();
          root.current?.focus({ preventScroll: true });
        }}
      />
      <p role="status" className="sr-only">
        <span key={said.count}>{said.text}</span>
      </p>
      <ReasonWindow {...reason} onClosed={onWindowClosed} />
    </div>
  );
}

/** Said by the board itself, in the same words for the mouse and the keyboard. */
const nothing = () => undefined;
const silent = { onDragStart: nothing, onDragOver: nothing, onDragEnd: nothing, onDragCancel: nothing };

type BoardColumnViewProps = {
  column: Column;
  headingId: string;
  /** True while a card is over it. The whole column is the target. */
  lit: boolean;
  sealed: string;
  /** The copy of the card the keyboard carries, while it is over this column. */
  carried: ReactNode;
  carriedTop?: number;
  children: ReactNode;
};

function BoardColumnView({ column: { status, cards, total }, headingId, lit, sealed, carried, carriedTop, children }: BoardColumnViewProps) {
  const { setNodeRef } = useDroppable({ id: status });
  const more = total - cards.length;
  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      className={cn("relative flex min-h-48 snap-start flex-col rounded-(--radius-card) p-2 transition-colors duration-(--duration-micro)", lit ? "bg-surface-raised outline-2 -outline-offset-2 outline-accent" : "bg-surface/45")}
    >
      {/* Where all five columns fit it stays at the top of the screen. The colour of the column lies over that of the page, so that no card shows through. */}
      <div className="bg-background 2xl:sticky 2xl:top-0 2xl:z-(--z-header)">
        <div className={cn("px-2 pt-2 pb-3 transition-colors duration-(--duration-micro)", lit ? "bg-surface-raised" : "bg-surface/45")}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 id={headingId} tabIndex={-1} className="type-studio-heading rounded-(--radius-button)">
              <StatusLabel tone={orderStatusDisplay[status].tone} className="text-(length:--text-studio-heading) font-semibold">
                {nameOf(status)}
              </StatusLabel>
            </h2>
            <p className="text-muted tabular-nums">
              {total.toLocaleString("en-IN")}
              <span className="sr-only"> {total === 1 ? "order" : "orders"}</span>
            </p>
          </div>
          {status === "delivered" ? <p className="mt-1 text-(length:--text-small) text-muted">Closed in the last 30 days</p> : null}
        </div>
      </div>
      {cards.length === 0 ? <p className="px-2 py-1 text-(length:--text-small) text-muted">No orders here.</p> : null}
      <ul role="list" className="flex flex-col gap-2">
        {children}
      </ul>
      {more > 0 ? (
        <Link href={ordersHref({ status, sealed })} className="flex min-h-11 items-center px-2 text-(length:--text-small) text-accent-strong underline underline-offset-4">
          {more.toLocaleString("en-IN")} more in the list
        </Link>
      ) : null}
      {carried ? (
        <div className="absolute inset-x-2 z-(--z-raised)" style={{ top: carriedTop }}>
          {carried}
        </div>
      ) : null}
    </section>
  );
}
