"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactElement, type ReactNode } from "react";
import { focusIsLost } from "@/components/studio/confirm-dialog";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import { useWindow } from "@/components/studio/use-window";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import type { FieldState } from "@/features/orders/studio-actions";
import { Refused } from "./refused";
import { noAnswer } from "./send-move";

type FormWindowProps = {
  /** The button that opens the window. It gets the keyboard back when the window closes. */
  trigger: ReactElement;
  title: string;
  description?: ReactNode;
  /** The order the form is about. It is sent along as `orderCode`. */
  orderCode: string;
  action: (formData: FormData) => Promise<FieldState>;
  /** The button that sends the form, named for what it does. */
  submit: string;
  danger?: boolean;
  /** Told what the server says of a change that was made. The window is closed then. */
  onDone: (text: string) => void;
  /** The fields, made anew at every opening. `problems` are the sentences for single fields, by their names; `refused` is true once the server has said no. */
  children: ReactNode | ((state: { problems: Record<string, string>; refused: boolean }) => ReactNode);
};

/**
 * A form that changes one thing about an order, in a window of its own, so
 * that the page stays something to read. When the server says no, when the
 * login has ended or no answer came back, the window stays open with what was
 * typed, and the sentence stands above the buttons.
 */
export function FormWindow({ trigger, title, description, children, ...form }: FormWindowProps) {
  const [open, setOpen, life] = useWindow();
  const [pending, start] = useTransition();
  return (
    // While the form is on its way the window stays: closing it would say that nothing happened.
    <Dialog key={life} open={open} onOpenChange={(next) => (pending ? undefined : setOpen(next))}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        title={title}
        description={description}
        closeLabel="Close"
        onOpenAutoFocus={(event) => {
          // The first field, not the cross that closes the window.
          const first = (event.currentTarget as HTMLElement).querySelector<HTMLElement>("input:not([type=hidden]), select, textarea");
          if (!first) return;
          event.preventDefault();
          first.focus();
        }}
        onCloseAutoFocus={(event) => {
          // The change may have brought other buttons, and the part has given the keyboard a place already.
          if (!focusIsLost()) event.preventDefault();
        }}
      >
        <WindowForm {...form} pending={pending} start={start} onClose={() => setOpen(false)}>
          {children}
        </WindowForm>
      </DialogContent>
    </Dialog>
  );
}

type WindowFormProps = Omit<FormWindowProps, "trigger" | "title" | "description"> & { pending: boolean; start: (task: () => Promise<void>) => void; onClose: () => void };

function WindowForm({ orderCode, action, submit, danger = false, onDone, pending, start, onClose, children }: WindowFormProps) {
  const [state, setState] = useState<FieldState>({});
  /** The name of the first wrong field of each refusal. A new array every time, so that the same field is focused again. */
  const [wrong, setWrong] = useState<readonly string[]>([]);
  const [refused, setRefused] = useState(false);
  const fields = useRef<HTMLFormElement>(null);

  // After the drawing, because a field may come only with the answer that asks for it.
  useEffect(() => {
    if (wrong.length > 0) fields.current?.querySelector<HTMLElement>(`[name="${wrong[0]}"]`)?.focus();
  }, [wrong]);

  /** The sentence of a field goes as soon as the field is changed. */
  const settle = ({ target }: FormEvent<HTMLFormElement>) => {
    const name = "name" in target ? String(target.name) : "";
    const gone = state.problems?.[name];
    if (!gone) return;
    const left = Object.entries(state.problems ?? {}).filter(([other]) => other !== name);
    setState(left.length > 0 ? { ...state, error: state.error === gone ? left[0][1] : state.error, problems: Object.fromEntries(left) } : {});
  };

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    setState({});
    start(async () => {
      let answer: FieldState;
      try {
        answer = await action(data);
      } catch (error) {
        // The person's access has changed, and the browser is on its way to another page.
        answer = sentElsewhere(error) ? {} : { error: noAnswer };
      }
      if (answer.done) {
        onClose();
        onDone(answer.done);
        return;
      }
      setState(answer);
      setRefused(answer.error !== undefined);
      setWrong(Object.keys(answer.problems ?? {}).slice(0, 1));
    });
  };

  // A sentence about one field stands at that field, and is not said twice.
  const refusal = state.error && !Object.values(state.problems ?? {}).includes(state.error) ? <Refused error={state.error} /> : null;
  return (
    // "dialog": sending it leaves nothing on the page behind, so a note that is being written there needs no question (LeaveGuard).
    <form ref={fields} method="dialog" onSubmit={send} onChange={settle} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="orderCode" value={orderCode} />
      {/* About single fields: above them, because the sentence points below. Anything else stands by the button that was pressed. */}
      {state.problems ? refusal : null}
      {typeof children === "function" ? children({ problems: state.problems ?? {}, refused }) : children}
      {state.problems ? null : refusal}
      <div className="flex flex-wrap gap-3 max-sm:*:grow">
        <Button variant="outline" size="sm" className="min-h-11" aria-disabled={pending || undefined} onClick={pending ? undefined : onClose}>
          Cancel
        </Button>
        <Button type="submit" variant={danger ? "danger" : "primary"} size="sm" className="min-h-11" aria-disabled={pending || undefined} aria-busy={pending || undefined}>
          {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
          {submit}
        </Button>
      </div>
    </form>
  );
}
