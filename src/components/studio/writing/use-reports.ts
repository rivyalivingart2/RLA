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
  if (doc.childCount === 1 && doc.firstChild?.type.name === "paragraph" && doc.content.size === 2) return emptyDoc;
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
  /** The text that the page and the editor both had last. */
  const known = useRef(value);
  /** True while the editor holds letters the page does not know of. */
  const waiting = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(() => {
    if (!waiting.current || !source.current || source.current.isDestroyed) return;
    waiting.current = false;
    known.current = asWritten(source.current.state.doc);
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

  // A text from somewhere else takes the place of the one here, with an Undo of its own.
  useEffect(() => {
    if (!editor || value === known.current) return;
    const echo = sameDoc(value, known.current);
    known.current = value;
    if (echo) return;
    waiting.current = false;
    const doc = opened(editor.schema, value);
    if (!doc) return broken.current();
    editor.view.updateState(EditorState.create({ doc, plugins: editor.state.plugins }));
    // Tells the tools what is true now.
    editor.view.dispatch(editor.state.tr.setMeta("addToHistory", false));
  }, [editor, value]);

  // The last letters are sent before anything a person can do with them: a press anywhere, a key command, leaving the page.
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
    };
  }, [flush]);

  return { changed, flush };
}
