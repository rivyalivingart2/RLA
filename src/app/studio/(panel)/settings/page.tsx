import type { Metadata } from "next";
import { ActionForm } from "@/components/studio/action-form";
import { StudioHeading } from "@/components/studio/studio-shell";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { getDb } from "@/db/client";
import { readSettings } from "@/features/settings/studio";
import { saveSettingsAction } from "@/features/settings/studio-actions";
import { requireOwner } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Settings" };

/** The contact details shown on the website. Saving changes the Contact page and the footer at once. */
export default async function StudioSettingsPage() {
  await requireOwner();
  const settings = await readSettings(getDb());
  return (
    <>
      <StudioHeading title="Settings" note="The contact details shown on the website. Leave a field empty to hide it." />
      <ActionForm action={saveSettingsAction} submit="Save" className="flex max-w-(--container-form) flex-col gap-5">
        <Field label="WhatsApp number" hint="With the country code, for example 91 83204 04132. Orders and the chat button go to this number.">
          <Input name="whatsapp" defaultValue={settings.whatsapp} inputMode="tel" maxLength={20} />
        </Field>
        <Field label="Phone number, as shown">
          <Input name="phone" defaultValue={settings.phone} maxLength={30} />
        </Field>
        <Field label="Email">
          <Input name="email" type="email" defaultValue={settings.email} maxLength={180} />
        </Field>
        <Field label="Address">
          <Textarea name="address" defaultValue={settings.address} rows={2} maxLength={300} />
        </Field>
        <Field label="Visiting hours">
          <Input name="hours" defaultValue={settings.hours} maxLength={200} />
        </Field>
        <Field label="How soon you reply">
          <Input name="replyTime" defaultValue={settings.replyTime} maxLength={200} />
        </Field>
        <Field label="Google Maps link" hint="The link behind “Open in Google Maps”.">
          <Input name="mapUrl" type="url" defaultValue={settings.mapUrl} maxLength={300} />
        </Field>
        <Field label="Place shown on the map" hint="An address or a plus code, such as 7W38+RQ Valak, Gujarat, India.">
          <Input name="mapPlace" defaultValue={settings.mapPlace} maxLength={200} />
        </Field>
        <Field label="Instagram link">
          <Input name="instagram" type="url" defaultValue={settings.instagram} maxLength={300} />
        </Field>
      </ActionForm>
    </>
  );
}
