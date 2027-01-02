"use client";

import { Section } from "@/components/studio/editor/editor-parts";
import { TextField } from "@/components/studio/editor/localized-field";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { consentLimits, type Consent } from "@/features/creations/consent";

/** What to write in the two texts, for each of the two records that need them. Kinds of answers only, never an example customer. */
const hints = {
  creation: {
    source: "Where the photographs come from, such as: taken in our studio, or sent to us on WhatsApp.",
    permission: "How and when the customer agreed to have the piece shown, such as: agreed on WhatsApp, and the day. Write no more about them than you need. For a piece that nobody ordered, write that.",
  },
  testimonial: {
    source: "Where the words come from, such as: a message on WhatsApp, a letter, or a review on Google.",
    permission: "How and when the customer agreed to have their words and their name shown, such as: agreed on WhatsApp, and the day. Write no more about them than you need.",
  },
} as const;

type PermissionPartProps = {
  /** The id of the part's heading. */
  id: string;
  what: keyof typeof hints;
  value: Consent;
  onChange: (part: Partial<Consent>) => void;
  /** The problems to point out at their fields. */
  shown: string[];
  /** Today's date in India (YYYY-MM-DD). */
  today: string;
};

/** Where a creation or a testimonial comes from, and the customer's permission. For staff only. */
export function PermissionPart({ id, what, value, onChange, shown, today }: PermissionPartProps) {
  const error = (about: RegExp) => shown.find((problem) => about.test(problem));
  return (
    <Section id={id} title="Permission" note={`Only for Studio: visitors never see this part. All three are needed before it can be published. If the customer takes the permission back, the owner deletes this ${what} for good, at the foot of this page: hiding it keeps everything about them here.`}>
      <TextField label="Source" hint={hints[what].source} value={value.source} error={error(/^(Write the|The) source\b/)} onChange={(source) => onChange({ source })} max={consentLimits.source} required />
      <TextField label="Permission" hint={hints[what].permission} value={value.permission} error={error(/^(Write the|The) permission\b/)} onChange={(permission) => onChange({ permission })} max={consentLimits.permission} rows={3} required />
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Approval date" hint="The day you looked at all this and decided that it may be shown." error={error(/\bapproval date\b/)} className="w-full sm:max-w-64" required>
          <Input type="date" max={today} value={value.approvedOn ?? ""} onChange={(event) => onChange({ approvedOn: event.target.value || null })} />
        </Field>
        <Button variant="outline" aria-disabled={value.approvedOn === today || undefined} onClick={() => onChange({ approvedOn: today })}>
          Today
          <span className="sr-only">: use today as the approval date</span>
        </Button>
      </div>
    </Section>
  );
}
