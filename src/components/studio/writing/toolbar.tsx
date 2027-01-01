"use client";

import { isMacOS, type Editor } from "@tiptap/core";
import { redoDepth, undoDepth } from "@tiptap/pm/history";
import { useEditorState } from "@tiptap/react";
import { Bold, ImagePlus, Italic, Link, List, ListOrdered, Quote, Redo2, Undo2, type LucideIcon } from "lucide-react";
import { Toolbar as Bar } from "radix-ui";
import { useRef } from "react";
import { cn } from "@/lib/utils";
import { chosenPicture } from "./picture-moves";
import { useStayInView } from "./stay-in-view";

type Name = "text" | "heading" | "smallHeading" | "bold" | "italic" | "link" | "bullets" | "numbers" | "quote" | "picture" | "undo" | "redo";

/** The tools in their order. One with an icon says what it is, and its key, when the mouse rests on it. */
const tools: { name: Name; label: string; icon?: LucideIcon; key?: string }[] = [
  { name: "text", label: "Text" },
  { name: "heading", label: "Heading" },
  { name: "smallHeading", label: "Small heading" },
  { name: "bold", label: "Bold", icon: Bold, key: "B" },
  { name: "italic", label: "Italic", icon: Italic, key: "I" },
  { name: "link", label: "Link", icon: Link, key: "K" },
  { name: "bullets", label: "Bullets", icon: List },
  { name: "numbers", label: "Numbers", icon: ListOrdered },
  { name: "quote", label: "Quote", icon: Quote },
  { name: "picture", label: "Picture", icon: ImagePlus },
  { name: "undo", label: "Undo", icon: Undo2, key: "Z" },
  { name: "redo", label: "Redo", icon: Redo2, key: "Y" },
];

/** The name of the key that goes with a letter. */
export const controlKey = () => (isMacOS() ? "Cmd" : "Ctrl");

/** What is true where the cursor is. Left out for what is no matter of on or off. */
function pressedNow(editor: Editor): Partial<Record<Name, boolean>> {
  const { $from } = editor.state.selection;
  // In a list within a list the innermost one counts.
  let around = "";
  for (let depth = $from.depth; depth > 0 && !around; depth -= 1) if ($from.node(depth).type.name !== "paragraph" && $from.node(depth).type.name !== "listItem") around = $from.node(depth).type.name;
  return {
    text: !around && $from.depth > 0,
    heading: editor.isActive("heading", { level: 2 }),
    smallHeading: editor.isActive("heading", { level: 3 }),
    bold: editor.isActive("bold"),
    italic: editor.isActive("italic"),
    link: editor.isActive("link"),
    bullets: around === "bulletList",
    numbers: around === "orderedList",
    quote: around === "blockquote",
  };
}

type ToolbarProps = {
  /** Null while the area is being made ready: the tools are there, and do nothing yet. */
  editor: Editor | null;
  /** The id of the text the tools are for. */
  controls: string;
  onLink: () => void;
  onPicture: () => void;
};

/**
 * The tools above the text: one Tab stop, arrow keys inside. After every tool
 * the cursor is in the text again. All are always in sight, in two rows on a
 * phone. While the text scrolls past they stay in view: always where the
 * screen has room for that, and on a phone, also one held sideways, only while
 * someone writes.
 */
export function Toolbar({ editor, controls, onLink, onPicture }: ToolbarProps) {
  const bar = useRef<HTMLDivElement>(null);
  useStayInView(bar);

  const now = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      current && !current.isDestroyed ? { pressed: pressedNow(current), onPicture: chosenPicture(current.state) !== null, undo: undoDepth(current.state) > 0, redo: redoDepth(current.state) > 0 } : null,
  });

  const run = (name: Name) => {
    if (!editor) return;
    if (name === "link") return onLink();
    if (name === "picture") return onPicture();
    const steps = editor.chain().focus();
    const change = {
      text: () => steps.clearNodes(),
      heading: () => steps.toggleHeading(2),
      smallHeading: () => steps.toggleHeading(3),
      bold: () => steps.toggleBold(),
      italic: () => steps.toggleItalic(),
      bullets: () => steps.toggleBulletList(),
      numbers: () => steps.toggleOrderedList(),
      quote: () => steps.toggleQuote(),
      undo: () => steps.undo(),
      redo: () => steps.redo(),
    }[name];
    change().run();
  };

  return (
    <Bar.Root
      ref={bar}
      aria-label="Tools for the text"
      aria-controls={controls}
      onKeyDown={(event) => {
        if (event.key === "Escape") editor?.commands.focus();
      }}
      className="top-0 z-(--z-raised) flex flex-wrap rounded-t-(--radius-field) border-b border-line bg-surface-raised group-focus-within/writing:sticky md:[@media(min-height:30rem)]:sticky"
    >
      {tools.map(({ name, label, icon: Icon, key }) => {
        const pressed = now?.pressed[name];
        const possible = now !== null && (name === "undo" ? now.undo : name === "redo" ? now.redo : name === "picture" || !now.onPicture);
        return (
          <Bar.Button
            key={name}
            aria-label={Icon ? label : undefined}
            title={Icon && now ? (key ? `${label} (${controlKey()} ${key})` : label) : undefined}
            aria-pressed={name === "undo" || name === "redo" || name === "picture" ? undefined : Boolean(pressed)}
            aria-disabled={!possible || undefined}
            aria-haspopup={name === "link" || name === "picture" ? "dialog" : undefined}
            // The text keeps the cursor, and a phone its keyboard, when a tool is pressed.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              if (possible) run(name);
            }}
            className={cn(
              "relative grid h-11 min-w-11 place-items-center px-2 text-(length:--text-small) font-semibold text-muted transition-colors duration-(--duration-micro) hover:text-accent-strong",
              "focus-visible:-outline-offset-2 after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 aria-pressed:text-accent-strong aria-pressed:after:bg-gold",
              "aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:text-muted",
            )}
          >
            {Icon ? <Icon aria-hidden="true" className="size-4.5" /> : label}
          </Bar.Button>
        );
      })}
    </Bar.Root>
  );
}
