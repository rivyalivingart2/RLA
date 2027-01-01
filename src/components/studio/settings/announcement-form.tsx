"use client";

import { useState } from "react";
import { AnnouncementBar } from "@/components/site/announcement-bar";
import { ActionForm } from "@/components/studio/action-form";
import { TextField, Translations } from "@/components/studio/editor/localized-field";
import { LoginLink } from "@/components/studio/login-link";
import { Checkbox } from "@/components/ui/choice";
import { announcementIn, announcementLimits, type Announcement } from "@/features/settings/announcement";
import { saveAnnouncementAction } from "@/features/settings/studio-actions";
import { loginEnded } from "@/lib/auth/constants";

/** The line above the menu of every public page: its words in three languages, its link, whether it is shown, and how it looks. */
export function AnnouncementForm({ saved }: { saved: Announcement }) {
  const [{ text, link, active }, setForm] = useState(saved);
  const [ended, setEnded] = useState(false);
  const change = (patch: Partial<Announcement>) => setForm((before) => ({ ...before, ...patch }));
  const shown = announcementIn({ text, link: link.trim(), active: true }, "en");

  const save = async () => {
    const form = new FormData();
    form.set("textEn", text.en);
    form.set("textHi", text.hi ?? "");
    form.set("textGu", text.gu ?? "");
    form.set("link", link);
    if (active) form.set("active", "yes");
    const answer = await saveAnnouncementAction(form);
    setEnded(answer.error === loginEnded);
    return answer;
  };

  return (
    <>
      <ActionForm action={save} submit="Save the announcement" className="flex max-w-(--container-form) flex-col gap-5">
        <Checkbox checked={active} onChange={(event) => change({ active: event.target.checked })}>
          Show the announcement bar
        </Checkbox>
        <TextField
          label="Text"
          hint="On a phone about 45 characters fit on one line."
          value={text.en}
          onChange={(en) => change({ text: { ...text, en } })}
          max={announcementLimits.text}
          rows={2}
          required={active}
        />
        <Translations items={[{ label: "Text", text, onChange: (next) => change({ text: next }), max: announcementLimits.text, rows: 2 }]} />
        <TextField label="Link" hint="A page of this website such as /shop, or an address that starts with https://" value={link} onChange={(typed) => change({ link: typed })} max={announcementLimits.link} optional />
        <div>
          <p className="text-(length:--text-small) font-semibold">This is how it looks</p>
          {shown ? (
            <div className="mt-2 font-sans">
              <AnnouncementBar announcement={shown} label="How the announcement looks" preview />
            </div>
          ) : null}
          <p className="type-caption mt-2">{shown ? (active ? "On every page of the website, above the menu, once it is saved." : "It is switched off, so visitors do not see it.") : "Write the text to see it here."}</p>
        </div>
      </ActionForm>
      {ended ? <LoginLink className="mt-2" /> : null}
    </>
  );
}
