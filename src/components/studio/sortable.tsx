"use client";

import { closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type Announcements, type DragEndEvent, type Modifier, type UniqueIdentifier } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type SortableProps<Item> = {
  items: Item[];
  /** A lasting id for an item. It must not change when the item is edited or moved. */
  idOf: (item: Item) => string;
  /** What an item is called on its buttons and in what a screen reader hears, such as its name or description. */
  nameOf: (item: Item, index: number) => string;
  /** Given the items in their new order. */
  onReorder: (items: Item[]) => void;
  /**
   * Draws one item. Put `controls` (the drag handle and the Move up and Move
   * down buttons) where they belong inside it. `controls` is empty when the
   * list has a single item.
   */
  children: (item: Item, index: number, controls: ReactNode) => ReactNode;
  /** The name of the whole list for screen readers, such as "Pictures, in the order shown". */
  label: string;
  /** How many items stand before this list and cannot be moved. They count in the places that are read out, so those are the numbers on the screen. */
  before?: number;
  className?: string;
  itemClassName?: string;
};

/** Keeps a dragged item in its column, so the page never moves sideways. */
const upAndDownOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });
const modifiers = [upAndDownOnly];

const instructions = "To pick up this item, press Space or Enter. Move it with the Up and Down arrow keys, then press Space or Enter again to put it down, or Escape to leave it where it was. The Move up and Move down buttons do the same.";

/** The look of the handle and the two move buttons: 44 px squares. */
const controlClasses = cn(
  "grid size-11 shrink-0 place-items-center rounded-(--radius-button) text-muted",
  "transition-colors duration-(--duration-micro) hover:bg-surface-raised hover:text-accent-strong",
  "aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-transparent aria-disabled:hover:text-muted",
);

/**
 * A list whose items can be put in another order: by dragging an item's handle
 * with a mouse or a finger, with the keyboard on the handle, or with the Move
 * up and Move down buttons that every item has. A screen reader hears which
 * item moved and where it is now.
 *
 *   <Sortable items={rows} idOf={(row) => row.uid} nameOf={(row) => row.name} onReorder={setRows} label="Variants">
 *     {(row, index, controls) => <div className="card flex">{controls}…</div>}
 *   </Sortable>
 */
export function Sortable<Item>({ items, idOf, nameOf, onReorder, children, label, before = 0, className, itemClassName }: SortableProps<Item>) {
  const dndId = useId();
  const [said, setSaid] = useState({ count: 0, text: "" });
  /** The move button that was pressed. It gets keyboard focus back when moving its row took it away. */
  const pressed = useRef<HTMLElement | null>(null);
  /** True once a picked-up item has left its place. Until then "picked up" is all there is to say. */
  const left = useRef(false);
  const ids = items.map(idOf);
  const order = ids.join(" ");

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // For browsers without pointer events. Where the pointer sensor works, it takes the touch first.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, scrollBehavior: "auto" }),
  );

  // A row that changes place is taken out of the page and put back, which drops keyboard focus in most browsers.
  useLayoutEffect(() => {
    const button = pressed.current;
    pressed.current = null;
    if (button && button.isConnected && document.activeElement !== button) button.focus();
  }, [order]);

  const say = (text: string) => setSaid((before) => ({ count: before.count + 1, text }));
  const placeOf = (id: UniqueIdentifier) => ids.indexOf(String(id));
  const named = (id: UniqueIdentifier) => {
    const index = placeOf(id);
    return index < 0 ? "The item" : nameOf(items[index], index);
  };
  const place = (index: number) => `position ${before + index + 1} of ${before + items.length}`;
  const position = (id: UniqueIdentifier) => place(placeOf(id));
  /** Starts a sentence with the item's name, which may begin with a small letter. */
  const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

  const announcements: Announcements = {
    onDragStart: ({ active }) => sentence(`${named(active.id)} picked up. It is at ${position(active.id)}.`),
    onDragOver: ({ active, over }) => {
      // The list reports an item over its own place the moment it is picked up, which would cut "picked up" short.
      if (over?.id === active.id && !left.current) return undefined;
      left.current = true;
      return sentence(over ? `${named(active.id)} is at ${position(over.id)}.` : `${named(active.id)} is outside the list.`);
    },
    onDragEnd: ({ active, over }) => sentence(over ? `${named(active.id)} put down at ${position(over.id)}.` : `${named(active.id)} put back where it was.`),
    onDragCancel: ({ active }) => `Moving cancelled. ${sentence(named(active.id))} is back at ${position(active.id)}.`,
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = placeOf(active.id);
    const to = placeOf(over.id);
    if (from >= 0 && to >= 0) onReorder(arrayMove(items, from, to));
  };

  /** Moves an item one place up (-1) or down (1). `button` is the button that was pressed, which keeps focus. */
  const move = (index: number, by: -1 | 1, button: HTMLElement) => {
    const name = nameOf(items[index], index);
    const to = index + by;
    if (to < 0 || to >= items.length) {
      say(sentence(by < 0 && before > 0 ? `${name} cannot go further up. It is at ${place(index)}.` : `${name} is already ${by < 0 ? "first" : "last"}.`));
      return;
    }
    pressed.current = button;
    onReorder(arrayMove(items, index, to));
    say(sentence(`${name} moved ${by < 0 ? "up" : "down"}. It is at ${place(to)}.`));
  };

  return (
    <>
      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={modifiers}
        accessibility={{ announcements, screenReaderInstructions: { draggable: instructions } }}
        onDragStart={() => {
          pressed.current = null;
          left.current = false;
        }}
        onDragEnd={onDragEnd}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ol role="list" aria-label={label} className={className}>
            {items.map((item, index) => (
              <SortableRow
                key={ids[index]}
                id={ids[index]}
                name={nameOf(item, index)}
                alone={items.length < 2}
                first={index === 0}
                last={index === items.length - 1}
                className={itemClassName}
                onMove={(by, button) => move(index, by, button)}
              >
                {(controls) => children(item, index, controls)}
              </SortableRow>
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <p role="status" className="sr-only">
        <span key={said.count}>{said.text}</span>
      </p>
    </>
  );
}

type SortableRowProps = {
  id: string;
  name: string;
  alone: boolean;
  first: boolean;
  last: boolean;
  className?: string;
  onMove: (by: -1 | 1, button: HTMLElement) => void;
  children: (controls: ReactNode) => ReactNode;
};

/** One item of the list, with its handle and its two move buttons. */
function SortableRow({ id, name, alone, first, last, className, onMove, children }: SortableRowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });

  const controls = alone ? null : (
    <div className="flex shrink-0 items-center">
      {/* A plain button, so it is announced as one. Only the handle stops the page from scrolling under a finger. */}
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...listeners}
        tabIndex={attributes.tabIndex}
        aria-describedby={attributes["aria-describedby"]}
        aria-pressed={attributes["aria-pressed"]}
        aria-label={`Drag to reorder ${name}`}
        title="Drag to reorder"
        className={cn(controlClasses, "cursor-grab touch-none select-none active:cursor-grabbing")}
      >
        <GripVertical aria-hidden="true" className="size-5" />
      </button>
      <button type="button" aria-label={`Move ${name} up`} title="Move up" aria-disabled={first || undefined} onClick={(event) => onMove(-1, event.currentTarget)} className={controlClasses}>
        <ArrowUp aria-hidden="true" className="size-5" />
      </button>
      <button type="button" aria-label={`Move ${name} down`} title="Move down" aria-disabled={last || undefined} onClick={(event) => onMove(1, event.currentTarget)} className={controlClasses}>
        <ArrowDown aria-hidden="true" className="size-5" />
      </button>
    </div>
  );

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("motion-reduce:transition-none!", isDragging && "relative z-(--z-raised) rounded-(--radius-card) shadow-menu", className)}
    >
      {children(controls)}
    </li>
  );
}
