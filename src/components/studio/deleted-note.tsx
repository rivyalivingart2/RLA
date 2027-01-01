"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { focusIsLost } from "@/components/studio/confirm-dialog";
import { Notice } from "@/components/ui/notice";

/*
 * Deleting something (an item of the library, a question) closes its page and
 * opens the list it was in, so what happened is said there. It is kept in the
 * browser's memory on the way, not in the address, where a reload would say it
 * again.
 */
let deleted: { list: string; name: string } | null = null;
let forgetting: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: typeof deleted) {
  deleted = next;
  listeners.forEach((listener) => listener());
}

/** Notes the name of what was deleted. `opened` is what the action threw when the server opened another page: only the `list` itself means that it was deleted. */
export function rememberDeleted(opened: unknown, list: string, name: string) {
  const { digest } = (opened ?? {}) as { digest?: unknown };
  if (typeof digest === "string" && digest.split(";").includes(list)) set({ list, name });
}

/** The line "Deleted: ..." for the top of a list. `list` is the list's address in Studio. Draws nothing unless something was deleted from it just before. */
export function DeletedNote({ list, className }: { list: string; className?: string }) {
  const name = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (deleted?.list === list ? deleted.name : null),
    () => null,
  );
  const line = useRef<HTMLDivElement>(null);

  // The button that was pressed is gone with its page, so keyboard focus starts here.
  useEffect(() => {
    if (name !== null && focusIsLost()) line.current?.focus();
  }, [name]);
  // Old news once the list is left. React may take a page away and put it straight back: that is no leaving.
  useEffect(() => {
    clearTimeout(forgetting);
    return () => {
      forgetting = setTimeout(() => set(null));
    };
  }, []);

  return name === null ? null : (
    <div ref={line} tabIndex={-1} className={className}>
      <Notice tone="success" title={`Deleted: ${name}`} className="p-3 wrap-anywhere" />
    </div>
  );
}
