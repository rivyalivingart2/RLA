"use client";

import { useDraggable } from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import Link from "next/link";
import { useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import type { OrderStatus } from "@/db/schema";
import { cn } from "@/lib/utils";
import { neededTone, pieceDetail } from "../list/words";
import type { Card } from "./board-doc";
import { MoveMenu } from "./move-menu";

type FaceProps = {
  card: Card;
  /** The handle beside the order ID. */
  handle: ReactNode;
  /** The button at the foot, or what stands there while the card cannot be moved. */
  foot: ReactNode;
  /** True for the copy that follows the finger or the keyboard. It is not in the page a second time for a screen reader. */
  copy?: boolean;
  className?: string;
};

/** What a card shows: no picture, no price, no phone number and no address. */
export function CardFace({ card, handle, foot, copy = false, className }: FaceProps) {
  const detail = [pieceDetail(card), card.source === "manual" ? "added by hand" : ""].filter(Boolean).join(", ");
  const code = "flex min-h-11 items-center text-(length:--text-small) font-medium whitespace-nowrap text-accent-strong tabular-nums";
  return (
    <div aria-hidden={copy || undefined} className={cn("rounded-(--radius-image) border border-line bg-surface py-1 pl-3 pr-1", copy && "cursor-grabbing shadow-menu", className)}>
      <div className="flex items-center justify-between gap-1">
        {copy ? (
          <span className={code}>{card.orderCode}</span>
        ) : (
          <Link href={`/studio/orders/${card.orderCode}`} prefetch={false} draggable={false} className={cn(code, "underline-offset-4 hover:underline")}>
            {card.orderCode}
          </Link>
        )}
        {handle}
      </div>
      <div className="pr-2">
        <p className="line-clamp-2 leading-snug font-semibold wrap-anywhere">{card.productName}</p>
        {detail ? <p className="text-(length:--text-small) text-muted first-letter:uppercase wrap-anywhere">{detail}</p> : null}
        <p className="mt-1 text-(length:--text-small) wrap-anywhere">{card.customerName}</p>
        {card.status === "delivered" ? <p className="text-(length:--text-small) text-muted">{card.delivered}</p> : <p className={cn("text-(length:--text-small)", neededTone[card.needed.mark ?? "none"])}>{card.needed.text}</p>}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-(length:--text-small) text-muted">
          {card.assignedName ? <span className="sr-only">Assigned to </span> : null}
          {card.assignedName ?? "Not assigned"}
        </span>
        {foot}
      </div>
    </div>
  );
}

const handleLook = "grid size-11 shrink-0 place-items-center rounded-(--radius-button) text-muted";
const Grip = () => <GripVertical aria-hidden="true" className="size-5" />;
const footLook = "flex min-h-11 items-center px-2 text-(length:--text-small) whitespace-nowrap";

/** The copy of a card that is being carried. `to` is the name of the column it is over, unless that is its own. */
export const CarriedCard = ({ card, to }: { card: Card; to?: string }) => (
  <CardFace
    copy
    card={card}
    handle={
      <span className={handleLook}>
        <Grip />
      </span>
    }
    foot={<span className={cn(footLook, "font-semibold", to && "text-accent-strong")}>{to ? `To ${to}` : "Move to"}</span>}
  />
);

type BoardCardProps = {
  card: Card;
  /** True while its move is on the way to the server. */
  sending: boolean;
  /** True while the keyboard carries it. */
  lifted: boolean;
  onHandleKey: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onHandleBlur: () => void;
  onMove: (to: OrderStatus) => void;
};

/**
 * One order on the board. With a mouse it can be taken anywhere except on its
 * buttons. A finger takes it by the handle only, so that a thumb on a card
 * scrolls the page. The keyboard uses the handle too, and "Move to" does the
 * same without dragging.
 */
export function BoardCard({ card, sending, lifted, onHandleKey, onHandleBlur, onMove }: BoardCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: card.orderCode, disabled: sending });
  const handle = useRef<HTMLButtonElement>(null);

  const onMouseDown = (event: MouseEvent) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    if (!button || button === handle.current) listeners?.onMouseDown(event);
  };

  return (
    <li ref={setNodeRef} data-card={card.orderCode} aria-busy={sending || undefined} onMouseDown={onMouseDown} className={cn(sending ? "opacity-60" : "pointer-fine:cursor-grab", isDragging && "opacity-40")}>
      <CardFace
        card={card}
        className={lifted ? "outline-2 -outline-offset-2 outline-accent" : undefined}
        handle={
          // While the card cannot be moved the handle stays, so that the keyboard does not lose its place.
          <button
            type="button"
            ref={handle}
            data-handle={card.orderCode}
            onTouchStart={(event) => listeners?.onTouchStart(event)}
            onKeyDown={onHandleKey}
            onBlur={onHandleBlur}
            aria-describedby={attributes["aria-describedby"]}
            aria-pressed={lifted || undefined}
            aria-disabled={sending || undefined}
            aria-label={`Move ${card.orderCode}`}
            title="Drag to another column"
            className={cn(handleLook, "cursor-grab touch-none select-none transition-colors duration-(--duration-micro) -outline-offset-2! hover:text-accent-strong active:cursor-grabbing")}
          >
            <Grip />
          </button>
        }
        foot={sending ? <span className={cn(footLook, "text-muted")}>Moving…</span> : <MoveMenu card={card} onMove={onMove} />}
      />
    </li>
  );
}
