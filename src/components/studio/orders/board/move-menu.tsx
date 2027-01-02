"use client";

import { ChevronDown } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { Fragment } from "react";
import { useWindow } from "@/components/studio/use-window";
import type { OrderStatus } from "@/db/schema";
import { orderStatusDisplay } from "@/features/orders/status";
import { cn } from "@/lib/utils";
import { movesOf, type Card } from "./board-doc";

/** The button "Move to" on a card, and the steps behind it: the same move as dragging. A step that will ask for a reason says so beforehand. */
export function MoveMenu({ card, onMove }: { card: Card; onMove: (to: OrderStatus) => void }) {
  const [open, setOpen, life] = useWindow();
  return (
    // Not modal: the page behind stays as it is, and the window for a reason can open straight out of the menu.
    <DropdownMenu.Root key={life} open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenu.Trigger
        data-menu={card.orderCode}
        className={cn(
          "flex min-h-11 shrink-0 items-center gap-1 rounded-(--radius-button) px-2 text-(length:--text-small) font-semibold whitespace-nowrap",
          "transition-colors duration-(--duration-micro) -outline-offset-2! hover:bg-surface-raised hover:text-accent-strong data-[state=open]:bg-surface-raised",
        )}
      >
        Move to
        <span className="sr-only"> another column: {card.orderCode}</span>
        <ChevronDown aria-hidden="true" className="size-4" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          collisionPadding={16}
          className={cn(
            "z-(--z-floating) max-h-(--radix-dropdown-menu-content-available-height) min-w-52 overflow-y-auto rounded-(--radius-card) bg-surface-raised p-2 text-foreground shadow-menu outline-none",
            "duration-(--duration-component) ease-(--ease-luxury) data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0",
          )}
        >
          {movesOf(card).map(({ to, why }) => (
            <Fragment key={to}>
              {to === "cancelled" ? <DropdownMenu.Separator className="my-2 h-px bg-line" /> : null}
              <DropdownMenu.Item
                onSelect={() => onMove(to)}
                className="type-studio-body flex min-h-11 cursor-pointer items-center justify-between gap-6 rounded-(--radius-button) px-3 outline-none data-[highlighted]:bg-surface data-[highlighted]:text-accent-strong"
              >
                {to === "cancelled" ? "Cancel the order" : orderStatusDisplay[to].label}
                {why ? <span className="text-(length:--text-small) text-muted">asks for a reason</span> : null}
              </DropdownMenu.Item>
            </Fragment>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
