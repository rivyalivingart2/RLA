"use client";

import { useId, useState, type ReactElement } from "react";
import { Checkbox, Radio } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { approvalWays, type ApprovalItem } from "@/db/schema";
import { approvalWayNames } from "@/features/orders/agreed";
import { reasonLength } from "@/features/orders/status";
import { recordApprovalAction, reopenApprovalAction, setAgreedPriceAction } from "@/features/orders/studio-actions";
import { FormWindow } from "./form-window";
import type { Agreement } from "./order-words";

type WindowProps = { of: Agreement; trigger: ReactElement; onDone: (text: string) => void };

const legend = "text-(length:--text-small) font-semibold";

/** The price agreed for the whole order. What the website showed the customer stays as it was. */
export function PriceWindow({ of, trigger, onDone }: WindowProps) {
  const approved = of.lines.some((line) => line.item === "price" && line.approved);
  const hint = ["Whole rupees.", of.shown && `The price on the website was ${of.shown}. It stays as it is.`, of.agreedPriceInr !== null && "Leave it empty to take the price out."].filter(Boolean).join(" ");
  return (
    <FormWindow trigger={trigger} title={`Agreed price for the whole order${of.pieces}`} orderCode={of.orderCode} action={setAgreedPriceAction} submit="Save the price" onDone={onDone}>
      {({ problems }) => (
        <>
          <input type="hidden" name="seen" value={of.agreedPriceInr ?? ""} />
          <Field label="Price in rupees" hint={hint} error={problems.price}>
            <div className="relative">
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-(length:--text-field) text-muted">
                ₹
              </span>
              <Input name="price" inputMode="numeric" autoComplete="off" maxLength={20} defaultValue={of.agreedPriceInr?.toLocaleString("en-IN") ?? ""} className="pl-9" />
            </div>
          </Field>
          {approved ? <p className="text-warning">The customer approved the old price. A new one counts as not approved until you record it again.</p> : null}
        </>
      )}
    </FormWindow>
  );
}

/** What the customer approved, how, and on which day. */
export function ApprovalWindow({ of, trigger, onDone }: WindowProps) {
  return (
    <FormWindow trigger={trigger} title="What did the customer approve?" orderCode={of.orderCode} action={recordApprovalAction} submit="Save the approval" onDone={onDone}>
      {({ problems }) => <ApprovalFields of={of} problems={problems} />}
    </FormWindow>
  );
}

/** What is wrong with a set of ticks or choices, under its legend. */
const SetProblem = ({ id, text }: { id: string; text?: string }) =>
  text ? (
    <p id={id} className="text-(length:--text-small) text-error">
      {text}
    </p>
  ) : null;
/** What connects one tick or choice of a set to that sentence. */
const marked = (id: string, text?: string) => (text ? { "aria-invalid": true, "aria-describedby": id } : {});

function ApprovalFields({ of, problems }: { of: Agreement; problems: Record<string, string> }) {
  const id = useId();
  const [ticked, setTicked] = useState<readonly ApprovalItem[]>([]);
  const open = of.lines.filter((line) => !line.approved);
  /** The price that would be approved, in words. Without one there is nothing to tick. */
  const price = of.agreedPriceInr !== null ? of.agreed : of.shown && `${of.shown}, as on the website`;
  const items = open.filter((line) => line.item !== "price" || price).map((line) => line.item);
  const [whats, hows] = [`${id}-what`, `${id}-how`];
  const all = ticked.length === items.length;
  const noTick = ticked.length === 0 ? problems.item : undefined;
  return (
    <>
      <input type="hidden" name="seen" value={of.agreedPriceInr ?? ""} />
      <fieldset>
        <legend className={legend}>Approved by the customer</legend>
        <SetProblem id={whats} text={noTick} />
        {items.length > 1 ? (
          <Checkbox checked={all} onChange={() => setTicked(all ? [] : items)} className="border-b border-line">
            {items.length < open.length ? "All of them except the price" : "All of them"}
          </Checkbox>
        ) : null}
        <div className="grid gap-x-6 sm:grid-cols-2">
          {open.map(({ item, name }) =>
            items.includes(item) ? (
              <Checkbox
                key={item}
                name="item"
                value={item}
                checked={ticked.includes(item)}
                onChange={(event) => setTicked(event.target.checked ? [...ticked, item] : ticked.filter((one) => one !== item))}
                className={item === "price" ? "sm:col-span-2" : undefined}
                {...marked(whats, noTick)}
              >
                {item === "price" ? `Price: ${price}` : name}
              </Checkbox>
            ) : (
              <p key={item} className="py-3 text-muted sm:col-span-2">
                Price: write down the agreed price first.
              </p>
            ),
          )}
        </div>
      </fieldset>
      {/* "Start date" alone would not say later which day the customer agreed to. */}
      {ticked.includes("startDate") ? (
        <Field label="The work starts on" hint="The day you agreed with the customer. It stands in the history and on the order card." error={problems.startOn} optionalText="optional">
          <Input type="date" name="startOn" className="max-w-56" />
        </Field>
      ) : null}
      <fieldset>
        <legend className={legend}>How</legend>
        <SetProblem id={hows} text={problems.how} />
        <div className="flex flex-wrap gap-x-6">
          {approvalWays.map((way) => (
            <Radio key={way} name="how" value={way} {...marked(hows, problems.how)}>
              {approvalWayNames[way]}
            </Radio>
          ))}
        </div>
      </fieldset>
      <Field label="On" error={problems.on}>
        <Input type="date" name="on" defaultValue={of.today} max={of.today} className="max-w-56" />
      </Field>
    </>
  );
}

/** Takes an approval back: a wrong tick, or the customer changed their mind. */
export function ReopenWindow({ of, trigger, onDone }: WindowProps) {
  return (
    <FormWindow trigger={trigger} title="Take an approval back" description="What you tick counts as not approved again. The history keeps both." orderCode={of.orderCode} action={reopenApprovalAction} submit="Take it back" onDone={onDone}>
      {({ problems }) => <ReopenFields of={of} problems={problems} />}
    </FormWindow>
  );
}

function ReopenFields({ of, problems }: { of: Agreement; problems: Record<string, string> }) {
  const id = useId();
  return (
    <>
      <fieldset>
        <legend className={legend}>Not approved any more</legend>
        <SetProblem id={id} text={problems.item} />
        <div className="grid gap-x-6 sm:grid-cols-2">
          {of.lines
            .filter((line) => line.approved)
            .map(({ item, name }) => (
              <Checkbox key={item} name="item" value={item} {...marked(id, problems.item)}>
                {name}
              </Checkbox>
            ))}
        </div>
      </fieldset>
      <Field label="Reason" hint="It is kept in the history of the order. Only Studio sees it." error={problems.reason} required>
        <Textarea name="reason" rows={2} maxLength={reasonLength.max} />
      </Field>
    </>
  );
}
