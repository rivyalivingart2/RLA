"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState, useTransition, type FormEvent, type RefObject } from "react";
import { ActionForm } from "@/components/studio/action-form";
import { LeaveGuard } from "@/components/studio/leave-guard";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { addNoteAction, finishFollowUpAction, type FieldState } from "@/features/orders/studio-actions";
import { cn } from "@/lib/utils";
import type { NoteRow } from "./order-words";
import { Part } from "./part";
import { Refused } from "./refused";
import { noAnswer } from "./send-move";
import { textButton } from "./text-button";

/** How many notes stand open at first, besides those whose day to follow up has come. */
const newestShown = 5;

/** What staff write down about an order. The field is the only one that stands open on the page. */
export function NotesPart({ orderCode, notes, today }: { orderCode: string; notes: NoteRow[]; today: string }) {
  const own = useRef<HTMLDivElement>(null);
  return (
    <Part title="Notes" saidInside>
      {(onDone, said) => (
        <div ref={own}>
          <NoteForm orderCode={orderCode} today={today} onDone={onDone} own={own} />
          {/* By the button that was pressed. Under a long list of notes nobody would see it. */}
          {said}
          <NoteList notes={notes} />
        </div>
      )}
    </Part>
  );
}

/** The notes, in the order they come: what is due first, then the newest. Older ones open at a press. */
function NoteList({ notes }: { notes: NoteRow[] }) {
  const [all, setAll] = useState(false);
  const firstHidden = useRef<HTMLLIElement>(null);
  const atFirst = notes.filter((note) => note.due).length + newestShown;
  const shown = all ? notes : notes.slice(0, atFirst);

  // The button that was pressed is gone, so the keyboard goes on from the first note it brought.
  useEffect(() => {
    if (all) firstHidden.current?.focus({ preventScroll: true });
  }, [all]);

  if (notes.length === 0) return null;
  return (
    <>
      <ul role="list" className="mt-4 border-t border-line">
        {shown.map((note, index) => (
          <li key={note.id} ref={index === atFirst ? firstHidden : undefined} tabIndex={index === atFirst ? -1 : undefined} className="border-b border-line py-3">
            <p className="whitespace-pre-line wrap-anywhere">{note.body}</p>
            <p className="mt-1 text-(length:--text-small) text-muted">
              {note.by}
              {note.followUp ? ". " : ""}
              {note.followUp ? (
                <span className={cn("whitespace-nowrap", note.due && "text-warning")}>
                  {note.followUp}
                  {note.done ? " (done)" : ""}
                </span>
              ) : null}
            </p>
            {note.followUp && !note.done ? (
              <ActionForm action={finishFollowUpAction} submit="Follow-up done" variant="ghost" size="sm" className="mt-1 -ml-4">
                <input type="hidden" name="noteId" value={note.id} />
              </ActionForm>
            ) : null}
          </li>
        ))}
      </ul>
      {shown.length < notes.length ? (
        <button type="button" onClick={() => setAll(true)} className={textButton}>
          Show all {notes.length}
          <span className="sr-only"> notes</span>
        </button>
      ) : null}
    </>
  );
}

type NoteFormProps = {
  orderCode: string;
  today: string;
  onDone: (text: string) => void;
  /** The part of the page whose own forms leave a note that is being written as it is. */
  own: RefObject<HTMLElement | null>;
};

function NoteForm({ orderCode, today, onDone, own }: NoteFormProps) {
  const [begun, setBegun] = useState(false);
  const [dated, setDated] = useState(false);
  const [refusal, setRefusal] = useState<FieldState>({});
  const [pending, start] = useTransition();

  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setRefusal({});
    start(async () => {
      try {
        const answer = await addNoteAction(data);
        if (answer.error) {
          setRefusal(answer);
          const [wrong] = Object.keys(answer.problems ?? {});
          if (wrong) form.querySelector<HTMLElement>(`[name="${wrong}"]`)?.focus();
          return;
        }
        form.reset();
        setBegun(false);
        setDated(false);
        onDone(answer.done ?? "");
      } catch (thrown) {
        // The person's access has changed, and the browser is on its way to another page.
        if (!sentElsewhere(thrown)) setRefusal({ error: noAnswer });
      }
    });
  };

  const { error, problems = {} } = refusal;
  return (
    <form onSubmit={add} onChange={refusal.problems ? () => setRefusal({}) : undefined} noValidate className="mt-2 flex flex-col gap-3">
      <input type="hidden" name="orderCode" value={orderCode} />
      <Field label="New note" hint="Only Studio sees notes." error={problems.body}>
        <Textarea name="body" rows={3} maxLength={2000} onChange={(event) => setBegun(event.target.value.trim() !== "")} />
      </Field>
      {dated ? (
        <Field label="Follow up on" hint="The note comes up on the dashboard on that day." error={problems.followUpOn}>
          <Input name="followUpOn" type="date" min={today} autoFocus className="max-w-56" />
        </Field>
      ) : null}
      {error && !Object.values(problems).includes(error) ? <Refused error={error} /> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="outline" size="sm" className="min-h-11" aria-disabled={pending || undefined} aria-busy={pending || undefined}>
          {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
          Add note
        </Button>
        <Button variant="ghost" size="sm" className="min-h-11" onClick={() => setDated(!dated)}>
          {dated ? "Without a date" : "With a follow-up date"}
        </Button>
      </div>
      <LeaveGuard active={begun} own={own} title="Leave without adding the note?" text="This note is not added yet. Add it first if you want to keep it." leaveLabel="Leave without adding" />
    </form>
  );
}
