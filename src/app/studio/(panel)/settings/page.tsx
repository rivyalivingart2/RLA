import type { Metadata } from "next";
import { ActionForm } from "@/components/studio/action-form";
import { AnnouncementForm } from "@/components/studio/settings/announcement-form";
import { StudioHeading } from "@/components/studio/studio-shell";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { getDb } from "@/db/client";
import { readAnnouncement, readSettings } from "@/features/settings/studio";
import { saveSettingsAction } from "@/features/settings/studio-actions";
import { requireOwner } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Settings" };

/** What the owner sets for the whole website: the announcement above the menu, and the contact details. Saving either changes the website at once. */
export default async function StudioSettingsPage() {
  const owner = await requireOwner();
  const db = getDb();
  const [settings, announcement] = await Promise.all([readSettings(db), readAnnouncement(db, owner)]);
  return (
    <>
      <StudioHeading title="Settings" note="What is saved here shows on the website at once." />

      <section aria-labelledby="announcement">
        <h2 id="announcement" className="type-studio-heading">
          Announcement bar
        </h2>
        <p className="type-caption mb-3 mt-1 max-w-(--container-form)">One line above the menu on every page of the website, such as holidays or the last day for festival orders.</p>
        {announcement === "forbidden" ? null : <AnnouncementForm saved={announcement} />}
      </section>

      <section aria-labelledby="contact-details" className="mt-10 border-t border-line pt-8">
        <h2 id="contact-details" className="type-studio-heading">
          Contact details
        </h2>
        <p className="type-caption mb-5 mt-1 max-w-(--container-form)">Shown on the Contact page and in the footer. Leave a field empty to hide it.</p>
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
      </section>
    </>
  );
}
