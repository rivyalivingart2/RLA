"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { HistoryRow } from "./order-words";
import { textButton } from "./text-button";

const shownAtFirst = 6;

/** Everything that happened to the order, newest first. A long history opens at a press. */
export function HistoryPart({ rows }: { rows: HistoryRow[] }) {
  const id = useId();
  const [all, setAll] = useState(false);
  const firstHidden = useRef<HTMLLIElement>(null);
  const shown = all ? rows : rows.slice(0, shownAtFirst);

  // The button that was pressed is gone, so the keyboard goes on from the first line it brought.
  useEffect(() => {
    if (all) firstHidden.current?.focus({ preventScroll: true });
  }, [all]);

  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="type-studio-heading">
        History
      </h2>
      <ol role="list" className="mt-1">
        {shown.map((row, index) => (
          // Lines are only ever added on top, so counted from the end each keeps its number.
          <li key={rows.length - index} ref={index === shownAtFirst ? firstHidden : undefined} tabIndex={index === shownAtFirst ? -1 : undefined} className="border-b border-line py-2.5 text-(length:--text-small)">
            <span className="block text-foreground wrap-anywhere">{row.text}</span>
            {row.reason ? <span className="block text-muted wrap-anywhere">Reason: {row.reason}</span> : null}
            <span className="text-muted">{row.by}</span>
          </li>
        ))}
      </ol>
      {shown.length < rows.length ? (
        <button type="button" onClick={() => setAll(true)} className={textButton}>
          Show all {rows.length}
          <span className="sr-only"> lines of the history</span>
        </button>
      ) : null}
    </section>
  );
}
