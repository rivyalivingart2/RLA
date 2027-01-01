"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { focusIsLost } from "@/components/studio/confirm-dialog";
import { Notice } from "@/components/ui/notice";

/*
 * Deleting an item closes its page and opens the library, so what happened is
 * said there. It is kept in the browser's memory on the way, not in the
 * address, where a reload would say it again.
 */
let deleted: string | null = null;
let forgetting: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(name: string | null) {
  deleted = name;
  listeners.forEach((listener) => listener());
}

/** Notes the description of a deleted item. `opened` is what the action threw when the server opened another page: only the library means that it was deleted. */
export function rememberDeleted(opened: unknown, name: string) {
  const { digest } = opened as { digest?: unknown };
  if (typeof digest === "string" && digest.split(";").includes("/studio/media")) set(name);
}

/** The line "Deleted: ..." for the top of the library. Draws nothing unless an item was deleted just before. */
export function DeletedNote({ className }: { className?: string }) {
  const name = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => deleted,
    () => null,
  );
  const line = useRef<HTMLDivElement>(null);

  // The button that was pressed is gone with its page, so keyboard focus starts here.
  useEffect(() => {
    if (name !== null && focusIsLost()) line.current?.focus();
  }, [name]);
  // Old news once the library is left. React may take a page away and put it straight back: that is no leaving.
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
