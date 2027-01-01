"use client";

import { ImagePlus, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, Radio } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { submitOrder, type OrderFormResult } from "@/features/orders/actions";
import { askedQuestions } from "@/features/orders/asked";
import type { ProductField } from "@/features/products/types";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

type Problem = keyof Dictionary["order"]["problems"];
type Labels = Dictionary["order"];

type OrderFormProps = {
  locale: Locale;
  /** The product's address in the shop. Left out for a custom order. */
  product?: string;
  /** The questions of this product, or of the custom order. */
  fields: ProductField[];
  /**
   * The sizes and options of a product that has them: one must be chosen.
   * `name` is the form's name for the choice, as the server reads it; each
   * option's `label` is its name, with its price when one is set.
   */
  variants?: { name: string; options: { id: string; label: string }[] };
  labels: Labels;
  /** Where the privacy policy is, when it can be read. */
  privacyHref?: string;
};

const steps = ["piece", "delivery", "you"] as const;
const photoTypes = ["image/jpeg", "image/png", "image/webp"];
const maxPhotos = 3;
const maxPhotoBytes = 3 * 1024 * 1024;
/** Hosts refuse a request much larger than this, so the photos together must stay under it. */
const maxUploadBytes = 4 * 1024 * 1024;
const answerName = (key: string) => `answer.${key}`;

/** Makes a photo smaller in the browser before it is sent: at most 1,800 px a side, as a JPG. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file; // The server checks and shrinks every photo again.
  }
}

/** What is wrong with one control, read from the browser's own checks. */
function problemOf(control: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): Problem | undefined {
  const value = control.value.trim();
  if (control instanceof HTMLInputElement && control.type === "checkbox") return control.required && !control.checked ? "consent" : undefined;
  if (control.required && !value) return "required";
  if (!value) return undefined;
  if (control.name === "phone") {
    const digits = value.replace(/\D/g, "").replace(/^0+/, "");
    return digits.length < 10 || digits.length > 15 ? "phone" : undefined;
  }
  if (control.name === "pincode") return /^\d{6}$/.test(value) ? undefined : "pincode";
  if (control.name === "neededBy") {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    return value < today ? "datePast" : undefined;
  }
  const { validity } = control;
  if (validity.typeMismatch) return "email";
  if (validity.tooShort) return "tooShort";
  if (validity.tooLong) return "tooLong";
  if (validity.rangeUnderflow || validity.rangeOverflow || validity.stepMismatch || validity.badInput) return "number";
  return undefined;
}

/**
 * The order form, in three steps: the piece, delivery, the customer's details.
 * The same form serves a product (with that product's questions) and a custom order.
 * The browser checks each step as the customer goes; the server checks everything again.
 */
export function OrderForm({ locale, product, fields, variants, labels, privacyHref }: OrderFormProps) {
  const [step, setStep] = useState(0);
  const [problems, setProblems] = useState<Record<string, Problem>>({});
  const [formProblem, setFormProblem] = useState<OrderFormResult["formProblem"]>();
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoProblem, setPhotoProblem] = useState<string>();
  const [sending, startSending] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  const asked = askedQuestions(fields, (key) => choices[key]);
  /** Notes the choice made for a question. Choices of questions that are no longer asked because of it are forgotten: if one comes back, it comes back empty. */
  const choose = (key: string, value: string) => {
    const next = { ...choices, [key]: value };
    const still = askedQuestions(fields, (other) => next[other]).map((field) => field.key);
    setChoices(Object.fromEntries(Object.entries(next).filter(([other]) => still.includes(other))));
  };
  const sentence = (name: string) => {
    const problem = problems[name];
    if (!problem) return undefined;
    const field = fields.find((candidate) => answerName(candidate.key) === name);
    return labels.problems[problem].replace("{min}", String(field?.min ?? 1)).replace("{max}", String(field?.max ?? 500));
  };

  const goTo = (next: number) => {
    setStep(next);
    // Move reading and keyboard focus to the new step's heading.
    requestAnimationFrame(() => heading.current?.focus());
  };

  /** Checks the controls of the steps up to `last`. Returns the first step with a problem, if any. */
  const check = (last: number): number | undefined => {
    const found: Record<string, Problem> = {};
    let firstStep: number | undefined;
    form.current?.querySelectorAll<HTMLFieldSetElement>("fieldset[data-step]").forEach((fieldset) => {
      const index = Number(fieldset.dataset.step);
      if (index > last) return;
      fieldset.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input[name], textarea[name], select[name]").forEach((control) => {
        if (control.type === "radio" || control.type === "file" || control.type === "hidden") return;
        const problem = problemOf(control);
        if (problem) {
          found[control.name] = problem;
          firstStep ??= index;
        }
      });
      // A set of radio buttons is one answer: it is missing when none is chosen.
      fieldset.querySelectorAll<HTMLFieldSetElement>("fieldset[data-required]").forEach((group) => {
        if (!group.querySelector("input:checked")) {
          found[group.dataset.required ?? ""] = "required";
          firstStep ??= index;
        }
      });
    });
    setProblems(found);
    return firstStep;
  };

  const focusFirstProblem = () =>
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true], fieldset[data-invalid] input")?.focus());

  const addPhotos = (chosen: FileList | null) => {
    const next = [...photos];
    let problem: string | undefined;
    for (const file of chosen ?? []) {
      if (!photoTypes.includes(file.type)) problem = labels.formProblems.photoType.replace("{name}", file.name);
      else if (file.size > maxPhotoBytes) problem = labels.formProblems.photoSize.replace("{name}", file.name);
      else if (next.length >= maxPhotos) problem = labels.formProblems.tooManyPhotos;
      else next.push(file);
    }
    setPhotos(next);
    setPhotoProblem(problem);
    if (picker.current) picker.current.value = "";
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const failedStep = check(step);
    if (failedStep !== undefined) {
      if (failedStep !== step) setStep(failedStep);
      focusFirstProblem();
      return;
    }
    if (step < steps.length - 1) {
      goTo(step + 1);
      return;
    }
    const data = new FormData(event.currentTarget);
    startSending(async () => {
      setFormProblem(undefined);
      const smaller = await Promise.all(photos.map(shrink));
      if (smaller.reduce((sum, blob) => sum + blob.size, 0) > maxUploadBytes) {
        setFormProblem({ kind: "photosTooLarge" });
        setStep(0);
        return;
      }
      data.delete("photos");
      smaller.forEach((blob, index) => data.append("photos", blob, photos[index].name));
      let result: OrderFormResult;
      try {
        result = await submitOrder(data); // On success this takes the customer to the receipt.
      } catch {
        result = { formProblem: { kind: "unavailable" } };
      }
      if (!result) return;
      const returned = (result.problems ?? {}) as Record<string, Problem>;
      setProblems(returned);
      setFormProblem(result.formProblem);
      // Open the first step that has something to fix.
      const names = Object.keys(returned);
      const target = form.current?.querySelector<HTMLElement>(names.map((name) => `[name="${name}"]`).join(", ") || "[data-none]");
      const targetStep = Number(target?.closest<HTMLFieldSetElement>("fieldset[data-step]")?.dataset.step ?? (result.formProblem?.kind.startsWith("photo") ? 0 : step));
      setStep(targetStep);
      focusFirstProblem();
    });
  };

  const stepProps = (index: number) => ({ "data-step": index, hidden: step !== index, className: "flex min-w-0 flex-col gap-6" });
  const formMessage = formProblem ? labels.formProblems[formProblem.kind].replace("{name}", formProblem.name ?? "") : undefined;

  return (
    <form
      ref={form}
      onSubmit={onSubmit}
      // An answer's message goes as soon as the customer changes that answer.
      onInput={(event) => {
        const { name } = event.target as HTMLInputElement;
        if (name && problems[name]) setProblems(Object.fromEntries(Object.entries(problems).filter(([key]) => key !== name)));
      }}
      noValidate
      className="flex flex-col gap-6"
    >
      <input type="hidden" name="locale" value={locale} />
      {product ? <input type="hidden" name="product" value={product} /> : null}
      {/* Which questions this page knows, so the server can tell when the product has got a new one since (`shownField` in features/orders/schema.ts). */}
      <input type="hidden" name="shown" value={fields.map((field) => field.key).join(" ")} />

      <div>
        {step > 0 ? (
          <button type="button" onClick={() => goTo(step - 1)} className="link-underline -ml-1 mb-3 min-h-11 px-1 text-(length:--text-small) text-muted hover:text-accent-strong">
            {labels.back}
          </button>
        ) : null}
        <p className="type-caption">{labels.stepOf.replace("{step}", String(step + 1)).replace("{total}", String(steps.length))}</p>
        <h2 ref={heading} tabIndex={-1} className="type-h3 mt-1 outline-none">
          {labels.steps[steps[step]]}
        </h2>
      </div>

      {formMessage ? <Notice tone="error" title={formMessage} /> : null}

      <fieldset {...stepProps(0)}>
        {/* A product with sizes or options is ordered as one of them, so that is asked first. */}
        {variants && variants.options.length > 0 ? (
          <Field label={labels.variant} error={sentence(variants.name)} required>
            <Select name={variants.name} defaultValue="">
              <option value="">{labels.choose}</option>
              {variants.options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}

        {asked.map((field) => {
          const name = answerName(field.key);
          if (field.type === "select" && field.options.length <= 4) {
            return (
              <fieldset key={field.key} data-required={field.required ? name : undefined} data-invalid={problems[name] ? "" : undefined}>
                <legend className="text-(length:--text-small) font-semibold">{field.label}</legend>
                {field.hint ? <p className="type-caption mt-1">{field.hint}</p> : null}
                <div className="mt-1">
                  {field.options.map((option) => (
                    <Radio key={option.value} name={name} value={option.value} onChange={() => choose(field.key, option.value)}>
                      {option.label}
                    </Radio>
                  ))}
                </div>
                {problems[name] ? <p className="text-(length:--text-small) text-error">{sentence(name)}</p> : null}
              </fieldset>
            );
          }
          return (
            <Field key={field.key} label={field.label} hint={field.hint} error={sentence(name)} required={field.required} optionalText={labels.optional}>
              {field.type === "select" ? (
                <Select name={name} defaultValue="" onChange={(event) => choose(field.key, event.target.value)}>
                  <option value="">{labels.choose}</option>
                  {field.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              ) : field.type === "number" ? (
                <Input name={name} type="number" inputMode="numeric" min={field.min ?? 1} max={field.max ?? 500} step={1} defaultValue={field.key === "quantity" ? 1 : undefined} className="max-w-40" />
              ) : (field.maxLength ?? 240) > 240 ? (
                <Textarea name={name} maxLength={field.maxLength} rows={5} />
              ) : (
                <Input name={name} maxLength={field.maxLength ?? 240} />
              )}
            </Field>
          );
        })}

        <Field label={labels.notes} hint={labels.notesHint} error={sentence("notes")} optionalText={labels.optional}>
          <Textarea name="notes" maxLength={1200} rows={4} />
        </Field>

        <div className="flex flex-col gap-2">
          <p className="text-(length:--text-small) font-semibold">
            {labels.photos} <span className="font-normal text-muted">({labels.optional})</span>
          </p>
          <p className="type-caption -mt-1">{labels.photosHint}</p>
          {photos.length > 0 ? (
            <ul className="flex flex-col">
              {photos.map((photo, index) => (
                <li key={`${photo.name}-${index}`} className="flex items-center justify-between gap-3 border-b border-line py-1">
                  <span className="min-w-0 truncate text-(length:--text-small)">{photo.name}</span>
                  <button
                    type="button"
                    aria-label={labels.removePhoto.replace("{name}", photo.name)}
                    onClick={() => setPhotos(photos.filter((_, other) => other !== index))}
                    className="grid size-11 shrink-0 place-items-center rounded-(--radius-button) text-muted hover:text-accent-strong"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <input ref={picker} type="file" accept={photoTypes.join(",")} multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => addPhotos(event.target.files)} />
          {photos.length < maxPhotos ? (
            <Button variant="outline" size="sm" className="self-start" onClick={() => picker.current?.click()}>
              <ImagePlus aria-hidden="true" /> {labels.addPhotos}
            </Button>
          ) : null}
          {photoProblem ? (
            <p role="alert" className="text-(length:--text-small) text-error">
              {photoProblem}
            </p>
          ) : null}
        </div>
      </fieldset>

      <fieldset {...stepProps(1)}>
        <Field label={labels.neededBy} hint={labels.neededByHint} error={sentence("neededBy")} optionalText={labels.optional}>
          <Input name="neededBy" type="date" className="max-w-56" />
        </Field>
        <Field label={labels.addressLine1} error={sentence("addressLine1")} required>
          <Input name="addressLine1" autoComplete="address-line1" minLength={3} maxLength={200} />
        </Field>
        <Field label={labels.addressLine2} error={sentence("addressLine2")} optionalText={labels.optional}>
          <Input name="addressLine2" autoComplete="address-line2" maxLength={200} />
        </Field>
        <Field label={labels.city} error={sentence("city")} required>
          <Input name="city" autoComplete="address-level2" minLength={2} maxLength={80} />
        </Field>
        <Field label={labels.state} error={sentence("state")} required>
          <Input name="state" autoComplete="address-level1" minLength={2} maxLength={80} />
        </Field>
        <Field label={labels.pincode} error={sentence("pincode")} required>
          <Input name="pincode" autoComplete="postal-code" inputMode="numeric" maxLength={6} className="max-w-40" />
        </Field>
      </fieldset>

      <fieldset {...stepProps(2)}>
        <Field label={labels.name} error={sentence("name")} required>
          <Input name="name" autoComplete="name" minLength={2} maxLength={100} />
        </Field>
        <Field label={labels.phone} hint={labels.phoneHint} error={sentence("phone")} required>
          <Input name="phone" type="tel" autoComplete="tel" maxLength={20} />
        </Field>
        <Field label={labels.email} error={sentence("email")} optionalText={labels.optional}>
          <Input name="email" type="email" autoComplete="email" maxLength={180} />
        </Field>
        <div>
          <Checkbox id="order-consent" name="consent" value="yes" required error={sentence("consent")}>
            {labels.consent}
          </Checkbox>
          {privacyHref ? (
            <Link href={privacyHref} target="_blank" className="link-underline ml-9 text-(length:--text-small) text-accent-strong">
              {labels.privacy}
            </Link>
          ) : null}
        </div>
      </fieldset>

      <div>
        <Button type="submit" loading={sending}>
          {step < steps.length - 1 ? labels.continue : sending ? labels.sending : labels.submit}
        </Button>
      </div>
    </form>
  );
}
