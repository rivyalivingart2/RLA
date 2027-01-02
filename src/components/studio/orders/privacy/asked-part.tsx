"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useEffectEvent, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { useQuestion } from "@/components/studio/confirm-dialog";
import { counted } from "@/components/studio/format";
import { LoginLink } from "@/components/studio/login-link";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import { Button } from "@/components/ui/button";
import { Radio } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { usePageLeft } from "@/components/use-page-left";
import type { CustomerLine } from "@/features/orders/privacy";
import { deleteOnRequestAction, findCustomerAction, type CustomerAnswer } from "@/features/orders/privacy-actions";
import { loginEnded } from "@/lib/auth/constants";
import { phoneWords } from "../list/words";
import { canGo, deleteLabel, deletionQuestion, finishBy, goesWith, standsNow, standsUntil, tickedAtOnce } from "./privacy-words";
import { DeleteButton, LineText, TickLine } from "./tick-line";
import { useDeletion } from "./use-deletion";

type AskedPartProps = {
  /** The order whose customer asked, when the page was opened from it. */
  order: string;
  /** The date in India. */
  today: string;
};

const noDate = "Choose the day on which the customer asked.";
const nowhere = "No order has this phone, email or order ID. Nothing is kept under it here.";

/** A customer asked for deletion: finds every order of that person and deletes the ticked ones, due or not. What is searched for never stands in the address. */
export function AskedPart({ order, today }: AskedPartProps) {
  const id = useId();
  const [typed, setTyped] = useState(order);
  const [found, setFound] = useState<CustomerAnswer | null>(null);
  const [looking, startLooking] = useTransition();
  /** What was looked for last. Coming back from an order's page looks again, as the order may have been cancelled there. */
  const last = useRef(order);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [what, setWhat] = useState<"order" | "photos">("order");
  const [askedOn, setAskedOn] = useState("");
  const [dateError, setDateError] = useState<string>();
  const dateField = useRef<HTMLInputElement>(null);
  const { answer, deleting, remove } = useDeletion(deleteOnRequestAction);
  const [ask, questionWindow] = useQuestion();
  usePageLeft(() => setTicked(new Set()));

  const look = (search: string) => {
    last.current = search;
    startLooking(async () => {
      let result: CustomerAnswer;
      try {
        result = await findCustomerAction({ search });
      } catch (error) {
        if (sentElsewhere(error)) return;
        result = { ok: false, error: "The orders could not be looked up. Check your connection and try again." };
      }
      // Only the last search counts.
      if (last.current === search) setFound(result);
    });
  };
  const lookAgain = useEffectEvent(() => {
    if (last.current) look(last.current);
  });
  useEffect(() => lookAgain(), []);

  const find = (event: FormEvent) => {
    event.preventDefault();
    if (looking || !typed.trim()) return;
    setTicked(new Set());
    setFound(null);
    look(typed);
  };

  const lines = found?.ok ? found.lines : [];
  const choices = lines.filter((line) => canGo(line, "order"));
  const withPhotos = choices.some((line) => line.photos > 0);
  const goes = withPhotos ? what : "order";
  const chosen = lines.filter((line) => ticked.has(line.id) && canGo(line, goes));
  const full = chosen.length >= tickedAtOnce;

  const press = () => {
    if (!askedOn) {
      setDateError(noDate);
      dateField.current?.focus();
      return;
    }
    ask(deletionQuestion(goes, chosen, askedOn), () => {
      const form = new FormData();
      for (const line of chosen) form.append(goes, line.id);
      form.set("askedOn", askedOn);
      remove(form, (ids) => {
        if (ids.length === 0) return;
        setTicked(new Set());
        setFound({ ok: true, lines: goes === "order" ? lines.filter((line) => !ids.includes(line.id)) : lines.map((line) => (ids.includes(line.id) ? { ...line, photos: 0 } : line)) });
      });
    });
  };

  return (
    <>
      {/* The field has no name, so the browser could not put it into an address either. */}
      <form onSubmit={find} className="mt-6">
        <Field label="Phone, email or order ID" hint="The whole number or address, not a part of it. Nothing is deleted by looking.">
          <div className="flex gap-2">
            <Input value={typed} onChange={(event) => setTyped(event.target.value)} maxLength={200} autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search" className="min-w-0" />
            <Button type="submit" variant="outline" aria-disabled={looking || undefined} aria-busy={looking || undefined}>
              {looking ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
              Find
            </Button>
          </div>
        </Field>
      </form>
      <div className="mt-4">{answer}</div>

      <p role="status" className="sr-only">
        {looking ? "Looking for the orders" : found?.ok ? (lines.length === 0 ? "" : `${counted(lines.length, "order", "orders")} found`) : ""}
      </p>
      {found && !found.ok ? (
        <Notice tone="error" title={found.error} className="mt-2">
          {found.error === loginEnded ? <LoginLink /> : null}
        </Notice>
      ) : null}
      {found?.ok && lines.length === 0 && !looking ? <p className="mt-2">{nowhere}</p> : null}

      {lines.length > 0 ? (
        <section aria-labelledby={`${id}-found`} className="mt-4">
          <h2 id={`${id}-found`} className="type-studio-heading">
            {counted(lines.length, "order", "orders")} found
          </h2>
          <ul role="list" aria-labelledby={`${id}-found`} className="mt-2">
            {lines.map((line) => (
              <TickLine
                key={line.id}
                orderCode={line.orderCode}
                customer={line.customerName}
                piece={[line.productName, line.variantName].filter(Boolean).join(", ")}
                tick={
                  canGo(line, goes)
                    ? { checked: ticked.has(line.id), disabled: deleting || (full && !ticked.has(line.id)), onChange: (on) => setTicked(new Set(on ? [...ticked, line.id] : [...ticked].filter((other) => other !== line.id))) }
                    : undefined
                }
              >
                <LineText tone="quiet">{[phoneWords(line.phone), line.email].filter(Boolean).join(", ")}</LineText>
                <Standing line={line} goes={goes} today={today} />
              </TickLine>
            ))}
          </ul>

          {choices.length > 0 ? (
            <div className="mt-6 flex flex-col gap-5">
              {withPhotos ? (
                <fieldset>
                  <legend className="text-(length:--text-small) font-semibold">What should go?</legend>
                  <div className="flex flex-wrap gap-x-6">
                    <Radio name={`${id}-what`} checked={what === "order"} onChange={() => setWhat("order")}>
                      The whole order
                    </Radio>
                    <Radio name={`${id}-what`} checked={what === "photos"} onChange={() => setWhat("photos")}>
                      Only the photos
                    </Radio>
                  </div>
                </fieldset>
              ) : null}
              <Field label="When did the customer ask?" hint={`Answer within 2 business days, and finish ${askedOn ? `by ${finishBy(askedOn)}` : "within 30 days"}.`} error={dateError} required>
                <Input
                  ref={dateField}
                  type="date"
                  value={askedOn}
                  max={today}
                  onChange={(event) => {
                    setAskedOn(event.target.value);
                    setDateError(undefined);
                  }}
                  className="max-w-56"
                />
              </Field>
              <div className="flex flex-wrap items-center gap-3">
                <DeleteButton label={deleteLabel(goes, chosen.length)} count={chosen.length} deleting={deleting} onPress={press} />
                {full ? <p className="type-caption">{tickedAtOnce} are ticked, the most for one time.</p> : null}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <section aria-labelledby={`${id}-elsewhere`} className="mt-10">
        <h2 id={`${id}-elsewhere`} className="type-studio-heading">
          What is not deleted here
        </h2>
        <div className="type-caption mt-2 flex flex-col gap-1">
          <p>
            Reviews, creations and testimonials of this person are deleted on their own screens:{" "}
            {[
              ["Reviews", "/studio/reviews"],
              ["Creations", "/studio/creations"],
              ["Testimonials", "/studio/testimonials"],
            ].map(([label, href], index) => (
              <span key={href}>
                {index > 0 ? ", " : null}
                <Link href={href} className="py-3.5 text-accent-strong underline decoration-line-strong underline-offset-4 hover:decoration-current">
                  {label}
                </Link>
              </span>
            ))}
            .
          </p>
          <p>Studio cannot reach your WhatsApp chats, printed order cards and order lists you downloaded. Delete those yourself.</p>
        </div>
      </section>
      {questionWindow}
    </>
  );
}

/** How an order stands: why it cannot go, or what goes of it. */
function Standing({ line, goes, today }: { line: CustomerLine; goes: "order" | "photos"; today: string }) {
  if (line.stopped) return <LineText tone="warning">{standsNow(line)}</LineText>;
  return (
    <>
      {line.direct ? null : <LineText tone="warning">Found by the same phone or email. Look at the name before you tick it.</LineText>}
      <LineText>{standsNow(line)}</LineText>
      <LineText tone="quiet">{goes === "photos" && line.photos === 0 ? "It has no photos." : goesWith(goes, line)}</LineText>
      {goes === "order" && line.keptUntil !== null && line.keptUntil >= today ? <LineText tone="quiet">{standsUntil(line.keptUntil)}</LineText> : null}
    </>
  );
}
