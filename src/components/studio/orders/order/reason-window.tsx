"use client";

import { LoaderCircle } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { listItems } from "@/features/orders/agreed";
import { orderStatusDisplay, reasonLength } from "@/features/orders/status";
import { Refused } from "./refused";
import type { AskedMove } from "./send-move";

const kept = "It is kept in the history of the order. Only Studio sees it.";

/** What the window says for each kind of move. The button that changes nothing comes first. */
function wordsFor({ why, from, to, open }: AskedMove): { title: string; text?: string; hint: string; keep: string; go: string; danger?: boolean } {
  const [here, there] = [from, to].map((status) => orderStatusDisplay[status].label);
  switch (why) {
    case "back":
      return { title: `Move it back to ${there}?`, hint: `${kept} For example: moved by mistake.`, keep: `Keep it in ${here}`, go: "Move it back" };
    case "cancel":
      return { title: "Cancel this order?", text: "It leaves the board and is closed today. The website does not tell the customer.", hint: kept, keep: "Keep the order", go: "Cancel the order", danger: true };
    case "reopen":
      return { title: "Take this order up again?", hint: kept, keep: "Leave it cancelled", go: "Take it up again" };
    case "approval":
      return { title: to === "making" ? "Start making without every approval?" : `Move it to ${there} without every approval?`, text: open.length > 0 ? `Not approved yet: ${listItems(open)}.` : undefined, hint: kept, keep: `Keep it in ${here}`, go: to === "making" ? "Start making" : `Move it to ${there}` };
  }
}

type ReasonWindowProps = {
  /** The move that waits for a reason. It stays here while the window fades out. */
  asked: AskedMove | null;
  open: boolean;
  /** The person changed their mind: nothing is moved. */
  onKeep: () => void;
  /** Sends the move. Answers with what went wrong, and the window then stays open with what was typed, or with null when it may close. */
  onSend: (reason: string) => Promise<string | null>;
  /** Puts the keyboard back on the page once the window is closed. */
  onClosed: () => void;
};

/** The one window that asks why an order is moved back, cancelled, taken up again, or started before everything is approved. Used by the board and by the page of an order. */
export function ReasonWindow({ asked, open, onKeep, onSend, onClosed }: ReasonWindowProps) {
  const [sending, setSending] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  if (!asked) return null;
  const { title, text, ...words } = wordsFor(asked);
  return (
    // While the move is on its way the window stays: closing it would say that nothing happened.
    <Dialog open={open} onOpenChange={(next) => (next || sending ? undefined : onKeep())}>
      <DialogContent
        title={title}
        description={[`${asked.orderCode}.`, text].filter(Boolean).join(" ")}
        closeLabel="Close"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          field.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
      >
        <ReasonForm key={`${asked.orderCode} ${asked.why}`} words={words} field={field} onKeep={onKeep} onSend={onSend} sending={sending} onSending={setSending} />
      </DialogContent>
    </Dialog>
  );
}

type ReasonFormProps = Pick<ReasonWindowProps, "onKeep" | "onSend"> & {
  words: Omit<ReturnType<typeof wordsFor>, "title" | "text">;
  field: React.RefObject<HTMLTextAreaElement | null>;
  sending: boolean;
  onSending: (sending: boolean) => void;
};

function ReasonForm({ words, field, onKeep, onSend, sending, onSending }: ReasonFormProps) {
  const [short, setShort] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;
    const reason = field.current?.value.trim() ?? "";
    setShort(reason.length < reasonLength.min);
    if (reason.length < reasonLength.min) return field.current?.focus();
    setError(null);
    onSending(true);
    const problem = await onSend(reason);
    onSending(false);
    setError(problem);
  };

  return (
    // "dialog", as in FormWindow: a note that is being written on the page behind stays as it is.
    <form method="dialog" onSubmit={send} noValidate className="flex flex-col gap-4">
      <Field label="Reason" hint={words.hint} error={short ? `Write a short reason, at least ${reasonLength.min} characters.` : undefined} required>
        <Textarea ref={field} rows={2} maxLength={reasonLength.max} onChange={() => setShort(false)} />
      </Field>
      {error ? <Refused error={error} /> : null}
      <div className="flex flex-wrap gap-3 max-sm:*:grow">
        <Button variant="outline" size="sm" className="min-h-11" aria-disabled={sending || undefined} onClick={sending ? undefined : onKeep}>
          {words.keep}
        </Button>
        <Button type="submit" variant={words.danger ? "danger" : "primary"} size="sm" className="min-h-11" aria-disabled={sending || undefined} aria-busy={sending || undefined}>
          {sending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
          {words.go}
        </Button>
      </div>
    </form>
  );
}
