"use client";

import { useRef, useState } from "react";
import { ActionForm } from "@/components/studio/action-form";
import { LeaveGuard } from "@/components/studio/leave-guard";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { createTestimonialAction } from "@/features/content/studio-actions";
import { testimonialLimits } from "@/features/testimonials/doc";

const nothing = { quote: "", authorName: "" };

/** The form that starts a testimonial. Once it is saved the server opens its editor. */
export function NewTestimonial() {
  const [typed, setTyped] = useState(nothing);
  const own = useRef<HTMLDivElement>(null);

  const start = async (form: FormData) => {
    try {
      return await createTestimonialAction(form);
    } catch (opened) {
      // Next keeps this page after it is left, so the next one begins with an empty form.
      if (sentElsewhere(opened)) setTyped(nothing);
      throw opened;
    }
  };

  return (
    <div ref={own}>
      <ActionForm action={start} submit="Start the testimonial" className="flex max-w-(--container-form) flex-col gap-6">
        <Field label="What the customer said" hint="In their own words. If they said it in Hindi or Gujarati, translate it into English here as closely as you can. In the editor you add what they wrote, and say that the English is a translation." required>
          <Textarea name="quote" value={typed.quote} onChange={(event) => setTyped({ ...typed, quote: event.target.value })} minLength={testimonialLimits.quoteMin} maxLength={testimonialLimits.quote} rows={6} />
        </Field>
        <Field label="Name" hint="Exactly as the customer agreed to be named." required>
          <Input name="authorName" value={typed.authorName} onChange={(event) => setTyped({ ...typed, authorName: event.target.value })} maxLength={testimonialLimits.authorName} autoComplete="off" />
        </Field>
      </ActionForm>
      <LeaveGuard active={Boolean(typed.quote || typed.authorName)} own={own} text="The new testimonial is not saved yet. Start it first if you want to keep it." />
    </div>
  );
}
