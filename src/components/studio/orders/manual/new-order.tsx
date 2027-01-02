"use client";

import { ChevronRight, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Section, smallButton } from "@/components/studio/editor/editor-parts";
import { calendarDate } from "@/components/studio/format";
import { LeaveGuard } from "@/components/studio/leave-guard";
import { LoginLink } from "@/components/studio/login-link";
import { noticeLink } from "@/components/studio/notice-link";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import { StickyBar } from "@/components/studio/sticky-bar";
import { Button } from "@/components/ui/button";
import { Radio } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { usePageLeft } from "@/components/use-page-left";
import { rupees } from "@/features/orders/agreed";
import { checkManualOrder, customPieceInWords, manualLimits, manualNotCertain } from "@/features/orders/manual";
import { answerName, orderLimits, variantField } from "@/features/orders/schema";
import { channelNames } from "@/features/orders/status";
import { createManualOrderAction, manualPieceAction, type FieldState, type ManualPiece } from "@/features/orders/studio-actions";
import type { CatalogueField } from "@/features/products/types";
import { loginEnded } from "@/lib/auth/constants";
import { customFirst, onceFor, priceRead, problemList, questionsNow, type Piece } from "./manual-doc";
import { letGo, PhotosField, type AddedPhoto } from "./photos-field";
import { PieceField } from "./piece-field";
import { QuestionField } from "./question-field";

type NewOrderProps = {
  pieces: Piece[];
  /** The questions about a custom piece. */
  customFields: CatalogueField[];
  /** The date in India. */
  today: string;
  /** A one-time id, made by the server for this visit. It becomes the id of the order. */
  orderId: string;
};

/**
 * The form for an order that came by WhatsApp, by phone or with a visit. Next
 * keeps this page after it is left, so once an order was saved from it the
 * next visit begins with an empty form.
 */
export function NewOrder(props: NewOrderProps) {
  const [round, setRound] = useState(0);
  const saved = useRef(false);
  usePageLeft(() => {
    if (!saved.current) return;
    saved.current = false;
    setRound((before) => before + 1);
  });
  return (
    <OrderForm
      key={round}
      {...props}
      orderId={onceFor(props.orderId, round)}
      onSaved={() => {
        saved.current = true;
      }}
    />
  );
}

const lookBelow = "Some fields need another look. Each one is marked below.";
const noPiece = "Choose the piece. If it is not in the shop, choose \"Something else\" above and describe it.";

/** What is known of the chosen piece: its sizes and questions come from the server once it is chosen. */
type Asked = { state: "loading" | "missing" } | { state: "here"; piece: ManualPiece };

function OrderForm({ pieces, customFields, today, orderId, onSaved }: NewOrderProps & { onSaved: () => void }) {
  const id = useId();
  /** Kept from the first drawing on: a later visit brings another one, but this form may have been sent with this one already. */
  const [once] = useState(orderId);
  /** What was typed, by the field's name. Answers are kept for each piece apart, so that going back to a piece brings them back. */
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [custom, setCustom] = useState(false);
  const [piece, setPiece] = useState<Piece | null>(null);
  const [asked, setAsked] = useState<Asked>({ state: "loading" });
  const [photos, setPhotos] = useState<AddedPhoto[]>([]);
  const [reading, setReading] = useState(false);
  const [answer, setAnswer] = useState<FieldState>({});
  /** Counts the refusals. A sentence that goes because its field was changed is none, and must not take the keyboard out of that field. */
  const [refusals, setRefusals] = useState(0);
  const [sending, startSending] = useTransition();
  const [saved, setSaved] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  /** The piece that was chosen last. The questions of an earlier one that arrive late are not wanted. */
  const wanted = useRef("");

  const place = custom ? "custom" : (piece?.product ?? "");
  const fields = custom ? customFirst(customFields) : asked.state === "here" && piece ? asked.piece.fields : [];
  const variants = !custom && asked.state === "here" && piece ? asked.piece.variants : [];
  const answerOf = (name: string) => typed[`${place} ${name}`] ?? "";
  const questions = questionsNow(fields, answerOf);
  const problems = answer.problems ?? {};
  const wrong = problemList(problems, questions, custom);
  const dirty = Boolean(piece) || photos.length > 0 || Object.values(typed).some((text) => text.trim() !== "");
  const busy = sending || saved;

  // What needs another look may be in a part that is closed. Keyboard focus goes to the list of it, above the form.
  useEffect(() => {
    if (refusals === 0) return;
    form.current?.querySelectorAll("details").forEach((part) => {
      if (part.querySelector("[aria-invalid=true]")) part.open = true;
    });
    notice.current?.focus();
  }, [refusals]);
  const refuse = (next: FieldState) => {
    setAnswer(next);
    setRefusals((before) => before + 1);
  };

  /** A field's sentence goes as soon as the field is changed. */
  const settle = (...names: string[]) => {
    if (!names.some((name) => problems[name])) return;
    const left = Object.fromEntries(Object.entries(problems).filter(([name]) => !names.includes(name)));
    setAnswer((before) => (Object.keys(left).length > 0 ? { ...before, problems: left } : {}));
  };
  const change = (key: string, name: string, text: string) => {
    setTyped((before) => ({ ...before, [key]: text }));
    settle(name);
  };
  const field = (name: string, start = "") => ({
    name,
    value: typed[name] ?? start,
    onChange: (event: { target: { value: string } }) => change(name, name, event.target.value),
  });

  const load = async (product: string) => {
    wanted.current = product;
    setAsked({ state: "loading" });
    let found: ManualPiece | null = null;
    try {
      found = await manualPieceAction({ product });
    } catch (error) {
      if (sentElsewhere(error)) return;
    }
    if (wanted.current === product) setAsked(found ? { state: "here", piece: found } : { state: "missing" });
  };
  const choose = (next: Piece | null) => {
    setPiece(next);
    settle("product", variantField);
    if (next) void load(next.product);
  };

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || reading) return;
    const data = new FormData(event.currentTarget);
    const raw = Object.fromEntries([...data].flatMap(([name, value]) => (typeof value === "string" ? [[name, value]] : [])));
    // Checked here first by the server's own rules, so that no photo travels for nothing.
    const checked = checkManualOrder(raw, { custom, fields, variants }, today);
    const found = { ...(checked.ok ? {} : checked.problems), ...(custom || piece ? {} : { product: noPiece }) };
    if (Object.keys(found).length > 0) return refuse({ error: lookBelow, problems: found });
    for (const { file, name } of photos) data.append("photos", file, name);
    startSending(async () => {
      try {
        refuse(await createManualOrderAction(data));
      } catch (error) {
        if (!sentElsewhere(error)) return refuse({ error: manualNotCertain });
        // The order's page is on its way.
        setSaved(true);
        onSaved();
        letGo(photos);
      }
    });
  };

  /** Leads to a field from the list of what needs another look. */
  const jump = (name: string) => {
    const target = form.current?.querySelector<HTMLElement>(`[name="${CSS.escape(name)}"]:not([type=hidden]), [data-field="${CSS.escape(name)}"]`);
    const part = target?.closest("details");
    if (part) part.open = true;
    target?.focus();
  };

  const question = (one: CatalogueField) => {
    const name = answerName(one.key);
    return (
      <QuestionField
        key={`${place} ${name}`}
        field={one}
        custom={custom}
        value={answerOf(name)}
        onChange={(text) => change(`${place} ${name}`, name, text)}
        error={problems[name]}
        required={custom && one.key === customPieceInWords}
      />
    );
  };

  return (
    <form ref={form} onSubmit={send} noValidate autoComplete="off" className="max-w-(--container-form)">
      <div ref={notice} tabIndex={-1} className={answer.error ? "mb-4" : undefined}>
        {answer.error ? (
          <Notice tone="error" title={answer.error}>
            {answer.error === loginEnded ? <LoginLink /> : null}
            {wrong.length > 0 ? (
              <ul role="list" className="flex flex-wrap gap-x-5">
                {wrong.map(({ name, label, text }) => (
                  <li key={name}>
                    {label ? (
                      <button type="button" onClick={() => jump(name)} className={noticeLink}>
                        {label}
                      </button>
                    ) : (
                      text
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
          </Notice>
        ) : null}
      </div>

      <div>
        <Section id={`${id}-customer`} title="Customer">
          <Field label="Name" error={problems.name} required>
            <Input {...field("name")} maxLength={100} autoComplete="off" autoCapitalize="words" />
          </Field>
          <Field label="Phone" hint="An Indian number needs no +91. Read it back to the customer: it cannot be changed later." error={problems.phone} required>
            <Input {...field("phone")} type="tel" maxLength={24} autoComplete="off" />
          </Field>
          <Field label="Email" optionalText="optional" error={problems.email}>
            <Input {...field("email")} type="email" maxLength={180} autoComplete="off" />
          </Field>
          <fieldset aria-describedby={problems.channel ? `${id}-channel` : undefined}>
            <legend className="text-(length:--text-small) font-semibold">How did the order come?</legend>
            <div className="flex flex-wrap gap-x-6">
              {Object.entries(channelNames).map(([value, label]) => (
                <Radio key={value} name="channel" value={value} checked={typed.channel === value} onChange={() => change("channel", "channel", value)} aria-invalid={problems.channel ? true : undefined}>
                  {label}
                </Radio>
              ))}
            </div>
            {problems.channel ? (
              <p id={`${id}-channel`} className="text-(length:--text-small) text-error">
                {problems.channel}
              </p>
            ) : null}
          </fieldset>
          <Field label="How did the customer agree that you keep these details?" hint={`For example: said yes on the phone on ${calendarDate(today)}.`} error={problems.consentNote} required>
            <Input {...field("consentNote")} maxLength={manualLimits.consentNote} autoComplete="off" />
          </Field>
        </Section>

        <Section id={`${id}-piece`} title="The piece">
          <input type="hidden" name="orderId" value={once} />
          <input type="hidden" name="product" value={custom ? "" : (piece?.product ?? "")} />
          <fieldset>
            <legend className="text-(length:--text-small) font-semibold">What was ordered?</legend>
            <div className="flex flex-wrap gap-x-6">
              {[false, true].map((other) => (
                <Radio
                  key={String(other)}
                  name={`${id}-kind`}
                  checked={custom === other}
                  onChange={() => {
                    setCustom(other);
                    settle("product", variantField, ...Object.keys(problems).filter((name) => name.startsWith(answerName(""))));
                  }}
                >
                  {other ? "Something else" : "A piece from the shop"}
                </Radio>
              ))}
            </div>
          </fieldset>
          {custom ? (
            questions.map(question)
          ) : (
            <>
              <PieceField pieces={pieces} value={piece} onChange={choose} error={problems.product} />
              {piece && asked.state === "loading" ? (
                <p role="status" className="type-caption">
                  Loading its sizes and questions…
                </p>
              ) : null}
              {piece && asked.state === "missing" ? (
                <Notice tone="warning" title="Its sizes and questions could not be loaded.">
                  <p>Your login may have ended, or the piece was taken out of the shop just now. What you typed is still here.</p>
                  <Button variant="ghost" size="sm" className="-ml-4 min-h-11" onClick={() => void load(piece.product)}>
                    Try again
                  </Button>
                </Notice>
              ) : null}
              {variants.length > 0 ? (
                <Field label="Size or option" optionalText="optional" error={problems[variantField]}>
                  <Select name={variantField} value={answerOf(variantField)} onChange={(event) => change(`${place} ${variantField}`, variantField, event.target.value)}>
                    <option value="">Not known yet</option>
                    {variants.map((variant) => (
                      <option key={variant.id} value={variant.id}>
                        {variant.name.en}
                        {variant.priceInr ? `, ${rupees(variant.priceInr)}` : ""}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : null}
              {questions.length > 0 ? <Closed label={`The questions of this piece (${questions.length}, all optional)`}>{questions.map(question)}</Closed> : null}
            </>
          )}
        </Section>

        <Section id={`${id}-known`} title="What you know already" note="All of this can be left empty.">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Number of pieces" error={problems.quantity}>
              <Input {...field("quantity", "1")} inputMode="numeric" maxLength={4} autoComplete="off" />
            </Field>
            <Field label="Agreed price for the whole order" error={problems.agreedPrice}>
              <div className="relative">
                <span aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted">
                  ₹
                </span>
                <Input {...field("agreedPrice")} inputMode="numeric" maxLength={20} autoComplete="off" className="pl-9" />
              </div>
              <p className="type-caption tabular-nums empty:hidden">{priceRead(typed.agreedPrice ?? "", typed.quantity ?? "1")}</p>
            </Field>
          </div>
          <Field label="Needed by" error={problems.neededBy}>
            <Input {...field("neededBy")} type="date" min={today} className="max-w-56" />
          </Field>
          <Field label="Notes" hint="What the customer asked for. It is printed on the order card." error={problems.notes}>
            <Textarea {...field("notes")} maxLength={orderLimits.notes} rows={4} />
          </Field>
          <PhotosField photos={photos} onChange={setPhotos} reading={reading} onReading={setReading} />
          <Closed label="Add the address now" hint="You can also add it later, once.">
            <Field label="Address" error={problems.addressLine1}>
              <Input {...field("addressLine1")} maxLength={200} autoComplete="off" />
            </Field>
            <Field label="Area or landmark" optionalText="optional" error={problems.addressLine2}>
              <Input {...field("addressLine2")} maxLength={200} autoComplete="off" />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="City" error={problems.city}>
                <Input {...field("city")} maxLength={80} autoComplete="off" />
              </Field>
              <Field label="PIN code" error={problems.pincode}>
                <Input {...field("pincode")} inputMode="numeric" maxLength={6} autoComplete="off" />
              </Field>
            </div>
            <Field label="State" error={problems.state}>
              <Input {...field("state")} maxLength={80} autoComplete="off" />
            </Field>
          </Closed>
        </Section>
      </div>

      <p className="type-caption mb-3">
        Read the name and the phone number back to the customer before you save. After that this order cannot be edited: only the price, the approvals and a missing address can still be filled in. Anything else goes into a note on the order&rsquo;s page.
      </p>

      <StickyBar className="sticky bottom-0 z-(--z-raised) -mx-1 flex flex-wrap items-center gap-3 bg-background/95 px-1 py-3 backdrop-blur-sm">
        {/* No submit button: with one, Enter in a field or Go on a phone's keyboard would save the order half filled in, and it cannot be edited afterwards. */}
        <Button onClick={() => form.current?.requestSubmit()} aria-disabled={busy || reading || undefined} aria-busy={busy || undefined}>
          {busy ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
          {busy ? "Saving the order…" : "Save the order"}
        </Button>
        <Link href="/studio/orders" className={smallButton("ghost")}>
          Cancel
        </Link>
        {saved ? (
          <p role="status" className="type-caption">
            Saved. Opening the order…
          </p>
        ) : null}
      </StickyBar>
      <LeaveGuard active={dirty && !saved} own={form} text="This order is not saved yet. Save it first if you want to keep it." />
    </form>
  );
}

/** A part of the form that stays out of the way until it is opened. What was typed in it is sent also when it is closed again. */
function Closed({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-(--radius-button) font-semibold text-accent-strong [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 transition-transform duration-(--duration-micro) group-open:rotate-90" />
        {label}
      </summary>
      {hint ? <p className="type-caption pl-6">{hint}</p> : null}
      <div className="flex flex-col gap-5 pt-3 pb-1">{children}</div>
    </details>
  );
}
