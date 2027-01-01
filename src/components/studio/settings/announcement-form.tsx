"use client";

import { AnnouncementBar } from "@/components/site/announcement-bar";
import { TextField, Translations } from "@/components/studio/editor/localized-field";
import { Checkbox } from "@/components/ui/choice";
import { announcementIn, announcementLimits, type Announcement } from "@/features/settings/announcement";
import { visitorsSee } from "./settings-doc";
import { SettingsSection } from "./settings-section";
import type { SettingsForm } from "./use-settings-form";

/** The line above the menu of every public page: its words in three languages, its link, whether it is shown, and how it looks. */
export function AnnouncementForm({ form }: { form: SettingsForm<Announcement> }) {
  const { values, saved, problems, change } = form;
  const { text, link, active } = values;
  const shown = announcementIn({ text, link: link.trim(), active: true }, "en");
  return (
    <SettingsSection
      title="Announcement bar"
      note="One line above the menu on every page of the website, such as holidays or the last day for festival orders."
      what="announcement"
      form={form}
      submit="Save the announcement"
    >
      <Checkbox name="active" checked={active} onChange={(event) => change({ active: event.target.checked })}>
        Show the announcement bar
      </Checkbox>
      <TextField
        label="Text"
        hint="On a phone about 45 characters fit on one line."
        error={problems.text}
        value={text.en}
        onChange={(en) => change({ text: { ...text, en } })}
        max={announcementLimits.text}
        rows={2}
        required={active}
      />
      <Translations items={[{ label: "Text", text, onChange: (next) => change({ text: next }), max: announcementLimits.text, rows: 2 }]} />
      <TextField
        label="Link"
        hint="A page of this website such as /shop, or an address that starts with https://"
        error={problems.link}
        value={link}
        onChange={(typed) => change({ link: typed })}
        max={announcementLimits.link}
        optional
      />
      <div>
        <p className="text-(length:--text-small) font-semibold">This is how it looks</p>
        {shown ? (
          <div className="mt-2 font-sans">
            <AnnouncementBar announcement={shown} label="How the announcement looks" preview />
          </div>
        ) : null}
        <p className="type-caption mt-2">{visitorsSee(values, saved)}</p>
      </div>
    </SettingsSection>
  );
}
