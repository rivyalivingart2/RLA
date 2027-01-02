"use client";

import { LoaderCircle } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { ActionForm } from "@/components/studio/action-form";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { addNoteAction, finishFollowUpAction } from "@/features/orders/studio-actions";
import type { NoteRow } from "./order-words";
import { Part } from "./part";
import { Refused } from "./refused";
import { noAnswer } from "./send-move";

/** What staff write down about an order. The field is the only one that stands open on the page. */
export function NotesPart({ orderCode, notes, today }: { orderCode: string; notes: NoteRow[]; today: string }) {
  return (
    <Part title="Notes">
      {(onDone) => (
        <>
          <NoteForm orderCode={orderCode} today={today} onDone={onDone} />
          {notes.length > 0 ? (
            <ul role="list" className="mt-4 border-t border-line">
              {notes.map((note) => (
                <li key={note.id} className="border-b border-line py-3">
                  <p className="whitespace-pre-line wrap-anywhere">{note.body}</p>
                  <p className="mt-1 text-(length:--text-small) text-muted">
                    {note.by}
                    {note.followUp ? ". " : ""}
                    {note.followUp ? (
                      <span className={note.due ? "text-warning" : undefined}>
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
          ) : null}
        </>
      )}
    </Part>
  );
}

function NoteForm({ orderCode, today, onDone }: { orderCode: string; today: string; onDone: (text: string) => void }) {
  const [dated, setDated] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setError(undefined);
    start(async () => {
      try {
        const answer = await addNoteAction(data);
        if (answer.error) return setError(answer.error);
        form.reset();
        setDated(false);
        onDone(answer.done ?? "");
      } catch (thrown) {
        // The person's access has changed, and the browser is on its way to another page.
        if (!sentElsewhere(thrown)) setError(noAnswer);
      }
    });
  };

  return (
    <form onSubmit={add} noValidate className="mt-2 flex flex-col gap-3">
      <input type="hidden" name="orderCode" value={orderCode} />
      <Field label="New note" hint="Only Studio sees notes.">
        <Textarea name="body" rows={3} maxLength={2000} />
      </Field>
      {dated ? (
        <Field label="Follow up on" hint="The note comes up on the dashboard on that day." className="max-w-72">
          <Input name="followUpOn" type="date" min={today} autoFocus />
        </Field>
      ) : null}
      {error ? <Refused error={error} /> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="outline" size="sm" className="min-h-11" aria-disabled={pending || undefined} aria-busy={pending || undefined}>
          {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
          Add note
        </Button>
        <Button variant="ghost" size="sm" className="min-h-11" onClick={() => setDated(!dated)}>
          {dated ? "Without a date" : "With a follow-up date"}
        </Button>
      </div>
    </form>
  );
}
