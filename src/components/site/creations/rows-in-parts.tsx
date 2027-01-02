"use client";

import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";

type RowsInPartsProps = {
  /** The rows of the wall, ready to be shown, and how many pieces hang in each. */
  rows: { row: ReactNode; pieces: number }[];
  /** How many pieces the button adds, at least. */
  step: number;
  /** How many pieces hang in the rows that are shown from the start, at least. */
  first: number;
  /** "Show {more} more". */
  label: string;
  /** What stands under the button while there are more, and after the last row once all are shown. */
  closing: { meanwhile: ReactNode; end: ReactNode };
};

/** How many rows it takes for so many pieces. */
function rowsFor(rows: RowsInPartsProps["rows"], pieces: number) {
  let hung = 0;
  const last = rows.findIndex((row) => (hung += row.pieces) >= pieces);
  return last < 0 ? rows.length : last + 1;
}

/** A long wall, a part at a time. The rows were divided for the whole wall, so none that is shown already ever moves. */
export function RowsInParts({ rows, step, first, label, closing }: RowsInPartsProps) {
  const [shown, setShown] = useState(() => rowsFor(rows, first));
  const added = useRef<HTMLDivElement>(null);
  const left = rows.slice(shown).reduce((sum, row) => sum + row.pieces, 0);
  const hanging = rows.slice(0, shown).reduce((sum, row) => sum + row.pieces, 0);
  const next = rowsFor(rows, hanging + step);
  const more = rows.slice(shown, next).reduce((sum, row) => sum + row.pieces, 0);
  // The first row that the last press added: the keyboard goes on from there.
  const [start, setStart] = useState<number | null>(null);

  const showMore = () => {
    const before = window.scrollY;
    flushSync(() => {
      setStart(shown);
      setShown(next);
    });
    added.current?.focus({ preventScroll: true });
    // The first new row stands where the button stood. Chrome would hold on to what comes after the rows instead, and the visitor would be somewhere else.
    window.scrollTo({ top: before, behavior: "instant" });
  };

  return (
    <>
      {rows.slice(0, shown).map(({ row }, index) => (
        <div key={index} ref={index === start ? added : undefined} tabIndex={index === start ? -1 : undefined} className="outline-none">
          {row}
        </div>
      ))}
      {left > 0 ? (
        <>
          <div className="mt-10">
            <Button
              variant="outline"
              onClick={showMore}
            >
              {label.replace("{more}", String(more))}
            </Button>
          </div>
          {closing.meanwhile}
        </>
      ) : (
        closing.end
      )}
    </>
  );
}
