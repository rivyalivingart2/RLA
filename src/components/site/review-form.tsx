"use client";

import { Star } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { submitReview, type ReviewFormResult } from "@/features/reviews/actions";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

type Labels = Dictionary["reviews"];

/** The "Write a review" button and its form. A review is saved as pending; staff approve it before it shows. */
export function ReviewForm({ product, locale, labels }: { product: string; locale: Locale; labels: Labels }) {
  const [result, setResult] = useState<ReviewFormResult>({});
  const [rating, setRating] = useState(0);
  const [sending, startSending] = useTransition();
  const problem = (name: string) => (result.problems?.[name] ? labels.problems[result.problems[name]] : undefined);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startSending(async () => {
      try {
        setResult(await submitReview(data));
      } catch {
        setResult({ formProblem: "unavailable" });
      }
    });
  };

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open && result.saved) {
          setResult({});
          setRating(0);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">{labels.write}</Button>
      </DialogTrigger>
      <DialogContent title={labels.write} closeLabel={labels.close}>
        {result.saved ? (
          <Notice tone="success" title={labels.savedTitle}>
            {labels.savedBody}
          </Notice>
        ) : (
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
            <p className="text-(length:--text-small) text-muted">{labels.writeIntro}</p>
            <input type="hidden" name="product" value={product} />
            <input type="hidden" name="locale" value={locale} />
            {result.formProblem ? <Notice tone="error" title={labels.formProblems[result.formProblem]} /> : null}

            <fieldset>
              <legend className="text-(length:--text-small) font-semibold">{labels.rating}</legend>
              <div className="mt-1 flex">
                {[1, 2, 3, 4, 5].map((value) => (
                  <label key={value} className="grid size-12 cursor-pointer place-items-center rounded-(--radius-button) has-focus-visible:outline-2 has-focus-visible:outline-accent">
                    <input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} className="sr-only" />
                    <span className="sr-only">{value === 1 ? labels.starsOne : labels.stars.replace("{count}", String(value))}</span>
                    <Star aria-hidden="true" className={value <= rating ? "size-7 fill-gold text-gold" : "size-7 text-line-strong"} />
                  </label>
                ))}
              </div>
              {problem("rating") ? <p className="text-(length:--text-small) text-error">{problem("rating")}</p> : null}
            </fieldset>
            <Field label={labels.body} error={problem("body")} required>
              <Textarea name="body" rows={4} maxLength={1000} />
            </Field>
            <Field label={labels.name} hint={labels.nameHint} error={problem("name")} required>
              <Input name="name" autoComplete="name" maxLength={80} />
            </Field>
            <Field label={labels.photo} hint={labels.photoHint} optionalText={labels.optional}>
              <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="text-(length:--text-small) text-muted file:mr-4 file:min-h-11 file:cursor-pointer file:rounded-(--radius-button) file:border file:border-solid file:border-gold file:bg-transparent file:px-4 file:text-foreground" />
            </Field>
            <Checkbox id="review-consent" name="consent" value="yes" error={problem("consent")}>
              {labels.consent}
            </Checkbox>
            <div>
              <Button type="submit" loading={sending}>
                {sending ? labels.sending : labels.submit}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
