/* What the forms of the Settings screen know without being drawn. Plain code, so it is tested. */
import { announcementSchema, type Announcement } from "@/features/settings/announcement";
import type { SettingsInput } from "@/features/settings/studio";
import { siteConfig } from "@/lib/site-config";

/*
 * The values of a form as one line of text, the way the server keeps them: a
 * space at the end, or the gaps in a telephone number, are no change. Comparing
 * two lines tells whether anything is unsaved.
 */

export const detailsLine = (details: SettingsInput): string =>
  JSON.stringify(Object.entries({ ...details, whatsapp: details.whatsapp.replace(/\D/g, "") }).map(([name, value]) => [name, value.trim()]).sort());

export function announcementLine(announcement: Announcement): string {
  // What the server would refuse is compared as it was typed.
  const { text, link, active } = announcementSchema(siteConfig.url).safeParse(announcement).data ?? announcement;
  return JSON.stringify([...[text.en, text.hi ?? "", text.gu ?? "", link].map((value) => value.trim()), active]);
}

/**
 * What visitors see of the announcement now, for the line under the picture of
 * the bar. `form` is what is typed, `saved` what the website shows. Nothing of
 * the form is public before it is saved, and that has to be said both ways.
 */
export function visitorsSee(form: Announcement, saved: Announcement): string {
  const isOn = ({ text, active }: Announcement) => active && text.en.trim() !== "";
  const live = isOn(saved);
  if (announcementLine(form) === announcementLine(saved)) return live ? "This is on every page of the website now, above the menu." : form.text.en.trim() ? "It is switched off, so visitors do not see it." : "Write the text to see it here.";
  if (isOn(form)) return live ? "Visitors see this once you save. Until then they see the announcement as it was." : "Visitors see it once you save.";
  if (live) return "Visitors still see the saved announcement until you save.";
  return form.text.en.trim() ? "It is switched off, so visitors do not see it." : "Write the text to see it here.";
}
