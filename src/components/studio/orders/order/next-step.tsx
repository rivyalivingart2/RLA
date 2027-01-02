"use client";

import { LoaderCircle } from "lucide-react";
import { useId, useRef, useState, type MouseEvent } from "react";
import { focusIsLost } from "@/components/studio/confirm-dialog";
import { LoginLink } from "@/components/studio/login-link";
import { Button } from "@/components/ui/button";
import { Radio } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { Select, Textarea } from "@/components/ui/input";
import { Notice, StatusLabel } from "@/components/ui/notice";
import { usePageLeft } from "@/components/use-page-left";
import type { ApprovalItem, OrderStatus } from "@/db/schema";
import { listItems } from "@/features/orders/agreed";
import { orderStatusDisplay, orderSteps, reasonLength, reasonNeeded } from "@/features/orders/status";
import { assignAction, changeStatusAction } from "@/features/orders/studio-actions";
import { loginEnded } from "@/lib/auth/constants";
import { ApprovalWindow } from "./approval-windows";
import { FormWindow } from "./form-window";
import type { Agreement } from "./order-words";
import { usePartSaid } from "./page-said";
import { ReasonWindow } from "./reason-window";
import { ReloadButton } from "./refused";
import { sendMove, type AskedMove } from "./send-move";
import { textButton } from "./text-button";

/** The step that usually comes next, and what its button is called. An order that is closed has none. */
const nextSteps: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  new: { to: "confirmed", label: "Confirm the order" },
  confirmed: { to: "making", label: "Start making" },
  making: { to: "shipped", label: "Mark as shipped" },
  shipped: { to: "delivered", label: "Mark as delivered" },
};

type NextStepProps = {
  status: OrderStatus;
  /** "since 3 Jan 2027" */
  since: string;
  /** What the customer has not approved yet. */
  open: ApprovalItem[];
  agreement: Agreement;
  assigned: { id: string | null; name: string | null };
  /** Who the order can be given to. Only for the owner. */
  people?: { id: string; name: string }[];
};

/** Where the order stands and what usually comes next. The one part of the page in a box, because it is what people come for. */
export function NextStep({ status, since, open, agreement, assigned, people }: NextStepProps) {
  const { orderCode } = agreement;
  const next = nextSteps[status];
  const waits = status === "confirmed" && open.length > 0;
  const id = useId();
  const { said, say, heading } = usePartSaid();
  const [problem, setProblem] = useState<{ error: string; reload: boolean } | null>(null);
  const [sending, setSending] = useState(false);
  const [asked, setAsked] = useState<AskedMove | null>(null);
  const [asking, setAsking] = useState(false);
  /** The button of the next step. It gets the keyboard back from the window for the reason. */
  const button = useRef<HTMLButtonElement>(null);

  usePageLeft(() => {
    setProblem(null);
    setAsking(false);
  });

  const onDone = (text: string) => {
    setProblem(null);
    say(text);
  };

  const send = async (to: OrderStatus, reason?: string): Promise<string | null> => {
    onDone("");
    const result = await sendMove({ orderCode, from: status, to, reason });
    if (!result) return null;
    if (result.ok) onDone(result.message);
    // The page did not know that a reason is needed, because the order was changed meanwhile. It is asked for now.
    else if (reason === undefined && result.why === "approval") {
      setAsked({ orderCode, from: status, to, why: "approval", open: result.open ?? [] });
      setAsking(true);
      return null;
    } else if (reason !== undefined && result.why !== "moved" && result.why !== "gone") return result.error;
    else setProblem({ error: result.error, reload: result.why === "uncertain" || result.why === "gone" });
    setAsking(false);
    return null;
  };

  const go = async (event: MouseEvent) => {
    // The second press of a double click would already be about the step after this one.
    if (!next || sending || event.detail > 1) return;
    const why = reasonNeeded(status, next.to, open);
    if (why) {
      setAsked({ orderCode, from: status, to: next.to, why, open });
      setAsking(true);
      return;
    }
    setSending(true);
    await send(next.to);
    setSending(false);
  };

  return (
    <section aria-labelledby={id} className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        <div>
          <h2 ref={heading} id={id} tabIndex={-1} className="type-studio-heading flex flex-wrap items-baseline gap-x-2 rounded-(--radius-button)">
            <StatusLabel tone={orderStatusDisplay[status].tone} className="text-(length:--text-studio-heading) font-semibold">
              {orderStatusDisplay[status].label}
            </StatusLabel>{" "}
            <span className="font-normal text-muted">{since}</span>
          </h2>
          <p className="flex flex-wrap items-center gap-x-2 text-muted">
            {assigned.name ? `Assigned to ${assigned.name}.` : "Assigned to no one."}
            {people ? <AssignWindow orderCode={orderCode} assigned={assigned} people={people} onDone={onDone} /> : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {waits ? <ApprovalWindow of={agreement} onDone={onDone} trigger={<Button size="sm" className="min-h-11">Record an approval</Button>} /> : null}
          {next ? (
            <Button ref={button} variant={waits ? "outline" : "primary"} size="sm" className="min-h-11" aria-disabled={sending || undefined} aria-busy={sending || undefined} onClick={go}>
              {sending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
              {next.label}
            </Button>
          ) : null}
          <StatusWindow orderCode={orderCode} status={status} open={open} onDone={onDone} />
        </div>
      </div>
      {waits ? <p className="mt-2 text-(length:--text-small) text-warning">Not approved yet: {listItems(open)}. Starting without {open.length === 1 ? "it" : "them"} needs a written reason.</p> : null}
      <p role="status" className={said ? "mt-2 text-(length:--text-small) text-success" : "sr-only"}>
        {said ? <span key={said.id}>{said.text}</span> : null}
      </p>
      {problem ? (
        <Notice tone="error" title={problem.error} className="mt-3 p-3">
          {problem.error === loginEnded ? <LoginLink /> : problem.reload ? <ReloadButton /> : null}
        </Notice>
      ) : null}
      <ReasonWindow
        asked={asked}
        open={asking}
        onKeep={() => setAsking(false)}
        onSend={(reason) => (asked ? send(asked.to, reason) : Promise.resolve(null))}
        onClosed={() => {
          if (focusIsLost()) (button.current ?? heading.current)?.focus({ preventScroll: true });
        }}
      />
    </section>
  );
}

/** Gives the order to somebody else, or to no one. */
function AssignWindow({ orderCode, assigned, people, onDone }: { orderCode: string; assigned: NextStepProps["assigned"]; people: { id: string; name: string }[]; onDone: (text: string) => void }) {
  return (
    <FormWindow
      trigger={
        <button type="button" className={textButton}>
          Change<span className="sr-only"> who it is assigned to</span>
        </button>
      }
      title="Who works on this order?"
      description="A staff member sees only the orders that are assigned to them."
      orderCode={orderCode}
      action={assignAction}
      submit="Save"
      onDone={() => onDone("Saved: who the order is assigned to.")}
    >
      <input type="hidden" name="from" value={assigned.id ?? ""} />
      <Field label="Assigned to">
        <Select name="staffId" defaultValue={assigned.id ?? ""}>
          <option value="">No one</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </Select>
      </Field>
    </FormWindow>
  );
}

/** Every other status, for the ways that are not the usual next step. */
function StatusWindow({ orderCode, status, open, onDone }: { orderCode: string; status: OrderStatus; open: ApprovalItem[]; onDone: (text: string) => void }) {
  return (
    <FormWindow
      trigger={
        <Button variant="ghost" size="sm" className="min-h-11">
          Other status
        </Button>
      }
      title="Change the status"
      description={`${orderCode} is in ${orderStatusDisplay[status].label} now.`}
      orderCode={orderCode}
      action={changeStatusAction}
      submit="Change the status"
      onDone={onDone}
    >
      {({ refused }) => <StatusFields status={status} open={open} refused={refused} />}
    </FormWindow>
  );
}

const reasonHints = {
  back: "Needed because the order moves back. For example: moved by mistake.",
  cancel: "Needed because the order is cancelled. The website does not tell the customer.",
  reopen: "Needed because a cancelled order is taken up again.",
  approval: "Needed because the customer has not approved everything yet:",
} as const;

function StatusFields({ status, open, refused }: { status: OrderStatus; open: ApprovalItem[]; refused: boolean }) {
  const [to, setTo] = useState<OrderStatus | null>(null);
  const why = to && reasonNeeded(status, to, open);
  return (
    <>
      <input type="hidden" name="from" value={status} />
      <fieldset>
        <legend className="text-(length:--text-small) font-semibold">New status</legend>
        {[...orderSteps, "cancelled" as const]
          .filter((value) => value !== status)
          .map((value) => (
            <Radio key={value} name="status" value={value} checked={to === value} onChange={() => setTo(value)}>
              {orderStatusDisplay[value].label}
            </Radio>
          ))}
      </fieldset>
      {/* The server may know of a reason that this page does not: then the field is there once it has said so. */}
      {why || refused ? (
        <Field label="Reason" hint={why ? [reasonHints[why], why === "approval" && `${listItems(open)}.`, "It is kept in the history."].filter(Boolean).join(" ") : "It is kept in the history."} required={Boolean(why)}>
          <Textarea name="reason" rows={2} maxLength={reasonLength.max} />
        </Field>
      ) : null}
    </>
  );
}
