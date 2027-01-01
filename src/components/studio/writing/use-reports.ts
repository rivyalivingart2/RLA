"use client";

import type { Editor } from "@tiptap/core";
import { Node, type Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { useCallback, useEffect, useRef } from "react";
import { emptyDoc, sameDoc } from "@/features/content/rich-doc";
import type { RichDoc } from "@/features/content/types";

/** The page is told at most once in so many milliseconds while someone is typing. */
const pause = 400;

/** A text as the editor holds it: one in which nothing is written has an empty line to write on. */
export const withLine = (doc: RichDoc): RichDoc => (doc.content.length > 0 ? doc : { type: "doc", content: [{ type: "paragraph" }] });
/**
 * A text of the editor as the page keeps it. An empty line alone is a text in
 * which nothing is written. Copied into plain objects: the editor's own have no
 * prototype, and a server action refuses to take those.
 */
function asWritten(doc: Node): RichDoc {
  // Always a new object, by which the area knows its own reports again.
  if (doc.childCount === 1 && doc.firstChild?.type.name === "paragraph" && doc.content.size === 2) return { ...emptyDoc };
  return JSON.parse(JSON.stringify(doc.toJSON())) as RichDoc;
}

/** The text as the editor's own document, or null when it holds something the editor does not know. */
function opened(schema: Schema, doc: RichDoc): Node | null {
  try {
    const node = Node.fromJSON(schema, withLine(doc));
    node.check();
    return node;
  } catch {
    return null;
  }
}

type Reports = {
  editor: Editor | null;
  value: RichDoc;
  onChange: (doc: RichDoc) => void;
  /** Called when a new `value` cannot be opened. */
  onBroken: () => void;
};

/** Keeps the text of the page and the text of the editor the same. Returns what to call at every change, and what sends the last letters at once. */
export function useReports({ editor, value, onChange, onBroken }: Reports): { changed: () => void; flush: () => void } {
  const tell = useRef(onChange);
  const broken = useRef(onBroken);
  const source = useRef(editor);
  /**
   * The editor that was last compared with the page. Next keeps a page that is
   * left alive, out of sight, but the editor in it is thrown away. The new one
   * that is made when the person comes back holds the text the page was first
   * opened with, whatever was written and saved since.
   */
  const filled = useRef<Editor | null>(null);
  /** The text that the page and the editor both had last. */
  const known = useRef(value);
  /**
   * The texts this editor has reported. When the page is slow to draw, one of
   * them comes back as `value` after more was typed and reported. That is no
   * text from somewhere else: it must not take the place of the newer one.
   */
  const reported = useRef(new WeakSet<RichDoc>());
  /** True while the editor holds letters the page does not know of. */
  const waiting = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(() => {
    if (!waiting.current || !source.current || source.current.isDestroyed) return;
    waiting.current = false;
    known.current = asWritten(source.current.state.doc);
    reported.current.add(known.current);
    tell.current(known.current);
  }, []);

  const changed = useCallback(() => {
    waiting.current = true;
    if (timer.current) return;
    flush();
    const again = () => {
      timer.current = waiting.current ? setTimeout(again, pause) : undefined;
      flush();
    };
    timer.current = setTimeout(again, pause);
  }, [flush]);

  useEffect(() => {
    tell.current = onChange;
    broken.current = onBroken;
    source.current = editor;
  });

  // A text from somewhere else takes the place of the one here, with an Undo of its own. So does the page's text in a new editor.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const another = filled.current !== editor;
    if (!another && (value === known.current || reported.current.has(value))) return;
    const echo = sameDoc(value, another ? asWritten(editor.state.doc) : known.current);
    filled.current = editor;
    known.current = value;
    if (echo && !another) return;
    if (!echo) {
      waiting.current = false;
      reported.current = new WeakSet();
      const doc = opened(editor.schema, value);
      if (!doc) return broken.current();
      editor.view.updateState(EditorState.create({ doc, plugins: editor.state.plugins }));
    }
    // Tells the tools what is true now.
    editor.view.dispatch(editor.state.tr.setMeta("addToHistory", false));
  }, [editor, value]);

  // The last letters are sent before anything a person can do with them: a press anywhere, a key command, leaving the page in whatever way.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.key === "Tab" || event.key === "Escape") flush();
    };
    document.addEventListener("pointerdown", flush, true);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("submit", flush, true);
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("beforeunload", flush, true);
    return () => {
      document.removeEventListener("pointerdown", flush, true);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("submit", flush, true);
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("beforeunload", flush, true);
      clearTimeout(timer.current);
      timer.current = undefined;
      // The editor is still whole at this moment. It is thrown away right after.
      flush();
    };
  }, [flush]);

  return { changed, flush };
}
