"use client";

import type { ComponentProps } from "react";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import type { SettingsField, SettingsInput } from "@/features/settings/studio";
import { SettingsSection } from "./settings-section";
import type { SettingsForm } from "./use-settings-form";

type ContactField = { name: SettingsField; label: string; hint?: string; max: number; rows?: number } & Pick<ComponentProps<"input">, "type" | "inputMode">;

/** The contact details in the order of the form. The server checks each again. */
const fields: ContactField[] = [
  { name: "whatsapp", label: "WhatsApp number", hint: "With the country code, for example 91 83204 04132. Orders and the chat button go to this number.", max: 20, inputMode: "tel" },
  { name: "phone", label: "Phone number, as shown", max: 30 },
  { name: "email", label: "Email", max: 180, type: "email" },
  { name: "address", label: "Address", max: 300, rows: 2 },
  { name: "hours", label: "Visiting hours", max: 200 },
  { name: "replyTime", label: "How soon you reply", max: 200 },
  { name: "mapUrl", label: "Google Maps link", hint: "The link behind “Open in Google Maps”.", max: 300, type: "url" },
  { name: "mapPlace", label: "Place shown on the map", hint: "An address or a plus code, such as 7W38+RQ Valak, Gujarat, India.", max: 200 },
  { name: "instagram", label: "Instagram link", max: 300, type: "url" },
];

/** The shop's contact details, which the Contact page and the footer show. */
export function ContactForm({ form }: { form: SettingsForm<SettingsInput> }) {
  const { values, problems, change } = form;
  return (
    <SettingsSection
      title="Contact details"
      note="Shown on the Contact page and in the footer. Leave a field empty to hide it."
      what="contact details"
      several
      form={form}
      submit="Save"
      className="mt-10 border-t border-line pt-8"
    >
      {fields.map(({ name, label, hint, max, rows, ...input }) => {
        const shared = { name, value: values[name], maxLength: max };
        const typed = (value: string) => change({ [name]: value });
        return (
          <Field key={name} label={label} hint={hint} error={problems[name]}>
            {rows ? <Textarea {...shared} rows={rows} onChange={(event) => typed(event.target.value)} /> : <Input {...shared} {...input} onChange={(event) => typed(event.target.value)} />}
          </Field>
        );
      })}
    </SettingsSection>
  );
}
