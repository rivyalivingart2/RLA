"use client";

import { useId, useState } from "react";
import { useQuestion } from "@/components/studio/confirm-dialog";
import { Button } from "@/components/ui/button";
import { usePageLeft } from "@/components/use-page-left";
import { deleteDueAction } from "@/features/orders/privacy-actions";
import type { DueRow } from "./due-rows";
import { deleteLabel, deletionQuestion, everything, tickedAtOnce } from "./privacy-words";
import { DeleteButton, LineText, TickLine } from "./tick-line";
import { useDeletion } from "./use-deletion";

type DuePartProps = {
  due: DueRow[];
  /** What would be due if it were not on hold. */
  held: DueRow[];
  /** There is more than one page can show. */
  more: boolean;
  /** How long things are kept, line by line. */
  keptLong: string[];
};

const lists = [
  { what: "photos", title: "Only the photos", text: "The order stays. Its reference photos go." },
  { what: "order", title: "The whole order", text: `Everything about it goes: ${everything}.` },
] as const;

/** What is due to be deleted today, in two lists, each with a button of its own. Nothing is ticked beforehand. */
export function DuePart({ due, held, more, keptLong }: DuePartProps) {
  const id = useId();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const { answer, deleting, remove } = useDeletion(deleteDueAction);
  const [ask, questionWindow] = useQuestion();
  usePageLeft(() => setTicked(new Set()));

  const tick = (ids: string[], on: boolean) => setTicked((before) => new Set(on ? [...before, ...ids] : [...before].filter((other) => !ids.includes(other))));
  const press = (what: DueRow["what"], rows: DueRow[]) =>
    ask(deletionQuestion(what, rows), () => {
      const form = new FormData();
      for (const row of rows) form.append(what, row.id);
      remove(form, (ids) => tick(ids, false));
    });

  return (
    <>
      <div className="mt-6">{answer}</div>
      {due.length === 0 ? <p className="mt-2">Nothing is due. Studio looks again each time you open this page.</p> : null}
      {lists.map(({ what, title, text }) => {
        const rows = due.filter((row) => row.what === what);
        if (rows.length === 0) return null;
        const chosen = rows.filter((row) => ticked.has(row.id));
        const full = chosen.length >= tickedAtOnce;
        const open = rows.filter((row) => !ticked.has(row.id)).slice(0, tickedAtOnce - chosen.length);
        return (
          <section key={what} aria-labelledby={`${id}-${what}`} className="mt-8 first-of-type:mt-2">
            <h2 id={`${id}-${what}`} className="type-studio-heading">
              {title} ({rows.length.toLocaleString("en-IN")})
            </h2>
            <p className="type-caption mt-1">{text}</p>
            <ul role="list" aria-labelledby={`${id}-${what}`} className="mt-2">
              {rows.map((row) => (
                <TickLine
                  key={row.id}
                  orderCode={row.orderCode}
                  customer={row.customer}
                  piece={row.piece}
                  tick={{ checked: ticked.has(row.id), disabled: deleting || (full && !ticked.has(row.id)), onChange: (on) => tick([row.id], on) }}
                >
                  <LineText>{row.why}</LineText>
                  <LineText tone="quiet">{row.goes}</LineText>
                </TickLine>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
              <DeleteButton label={deleteLabel(what, chosen.length)} count={chosen.length} deleting={deleting} onPress={() => press(what, chosen)} />
              {rows.length > 3 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="min-h-11"
                  aria-disabled={deleting || undefined}
                  onClick={() => (deleting ? undefined : chosen.length > 0 ? tick(rows.map((row) => row.id), false) : tick(open.map((row) => row.id), true))}
                >
                  {chosen.length > 0 ? "Take the ticks off" : rows.length > tickedAtOnce ? `Tick the first ${tickedAtOnce}` : `Tick all ${rows.length}`}
                </Button>
              ) : null}
            </div>
            <p role="status" className="type-caption mt-2">
              {full && rows.length > tickedAtOnce ? `${tickedAtOnce} are ticked, the most for one time. The others come after them.` : null}
            </p>
          </section>
        );
      })}
      {more ? <p className="mt-4">There is more than this page can show. The rest comes up once these are done.</p> : null}

      {held.length > 0 ? (
        <section aria-labelledby={`${id}-held`} className="mt-8">
          <h2 id={`${id}-held`} className="type-studio-heading">
            On hold ({held.length.toLocaleString("en-IN")})
          </h2>
          <p className="type-caption mt-1">These would be due, but you put them on hold. To let them go, lift the hold on the order&apos;s own page.</p>
          <ul role="list" aria-labelledby={`${id}-held`} className="mt-2">
            {held.map((row) => (
              <TickLine key={row.id} orderCode={row.orderCode} customer={row.customer} piece={row.piece}>
                <LineText tone="warning">On hold: {row.holdReason}</LineText>
                <LineText tone="quiet">{row.why}</LineText>
              </TickLine>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby={`${id}-kept`} className="mt-10">
        <h2 id={`${id}-kept`} className="type-studio-heading">
          How long things are kept
        </h2>
        <ul role="list" className="type-caption mt-2 flex flex-col gap-1">
          {keptLong.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
      {questionWindow}
    </>
  );
}
