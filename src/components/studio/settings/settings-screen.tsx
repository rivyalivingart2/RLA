"use client";

import { useRef } from "react";
import { LeaveGuard } from "@/components/studio/leave-guard";
import type { Announcement } from "@/features/settings/announcement";
import type { SettingsInput } from "@/features/settings/studio";
import { saveAnnouncementAction, saveSettingsAction } from "@/features/settings/studio-actions";
import { AnnouncementForm } from "./announcement-form";
import { ContactForm } from "./contact-form";
import { announcementLine, detailsLine } from "./settings-doc";
import { useSettingsForm } from "./use-settings-form";

/**
 * The two forms of the Settings screen. Each is saved by its own button and
 * knows nothing of the other. Leaving the page asks once, for both.
 */
export function SettingsScreen({ announcement, details }: { announcement: Announcement; details: SettingsInput }) {
  const forms = useRef<HTMLDivElement>(null);
  const bar = useSettingsForm({ given: announcement, lineOf: announcementLine, send: saveAnnouncementAction });
  const contact = useSettingsForm({ given: details, lineOf: detailsLine, send: saveSettingsAction });
  return (
    <div ref={forms}>
      <AnnouncementForm form={bar} />
      <ContactForm form={contact} />
      {/* Their version takes the place of what is unsaved, which the person has agreed to. */}
      <LeaveGuard active={[bar, contact].some((form) => form.unsaved && !form.opening)} own={forms} />
    </div>
  );
}
