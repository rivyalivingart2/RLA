"use client";

import Link from "next/link";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { focusIsLost } from "@/components/studio/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import { noticeLink } from "./notice-link";

/*
 * Deleting something (an item of the library, a question, a creation, a
 * testimonial) closes its page and opens the list it was in, so what happened
 * is said there. It is kept in the browser's memory on the way, not in the
 * address, where a reload would say it again.
 */
let deleted: { list: string; name: string; left: LeftPicture[] } | null = null;
let forgetting: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: typeof deleted) {
  deleted = next;
  listeners.forEach((listener) => listener());
}

/** A picture of the library that only the deleted thing used. */
export type LeftPicture = { id: string; alt: string };

/** Notes the name of what was deleted, and the pictures that are used nowhere since. `opened` is what the action threw when the server opened another page: only the `list` itself means that it was deleted. */
export function rememberDeleted(opened: unknown, list: string, name: string, left: LeftPicture[] = []) {
  const { digest } = (opened ?? {}) as { digest?: unknown };
  if (typeof digest === "string" && digest.split(";").includes(list)) set({ list, name, left });
}

/** The line "Deleted: ..." for the top of a list, with a way to each picture that was left behind. `list` is the list's address in Studio. Draws nothing unless something was deleted from it just before. */
export function DeletedNote({ list, className }: { list: string; className?: string }) {
  const gone = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (deleted?.list === list ? deleted : null),
    () => null,
  );
  const line = useRef<HTMLDivElement>(null);

  // The button that was pressed is gone with its page, so keyboard focus starts here.
  useEffect(() => {
    if (gone && focusIsLost()) line.current?.focus();
  }, [gone]);
  // Old news once the list is left. React may take a page away and put it straight back: that is no leaving.
  useEffect(() => {
    clearTimeout(forgetting);
    return () => {
      forgetting = setTimeout(() => set(null));
    };
  }, []);

  if (!gone) return null;
  const { name, left } = gone;
  return (
    <div ref={line} tabIndex={-1} className={className}>
      <Notice tone="success" title={`Deleted: ${name}`} className="p-3 wrap-anywhere">
        {left.length > 0 ? (
          <>
            <p>{left.length === 1 ? "This is used nowhere now. It can still be opened at its own address until you delete it from the library too:" : "These are used nowhere now. They can still be opened at their own addresses until you delete them from the library too:"}</p>
            <ul role="list">
              {left.map(({ id, alt }) => (
                <li key={id}>
                  <Link href={`/studio/media/${id}`} className={noticeLink}>
                    {alt.trim() || "A picture without a description"}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </Notice>
    </div>
  );
}
