"use client";

import { LoaderCircle } from "lucide-react";
import { useId, type FormEvent, type ReactNode } from "react";
import { LoginLink } from "@/components/studio/login-link";
import { unsavedChanges } from "@/components/studio/status";
import { TwoEditorsNotice } from "@/components/studio/two-editors-notice";
import { Button } from "@/components/ui/button";
import { StatusLabel } from "@/components/ui/notice";
import type { SettingsForm } from "./use-settings-form";

type SettingsSectionProps<Values extends object> = {
  title: string;
  note: string;
  /** What the form holds, as in "saved these contact details". */
  what: string;
  /** True when that is several things. */
  several?: boolean;
  /** What `useSettingsForm` gave. */
  form: SettingsForm<Values>;
  /** The text of the button. */
  submit: string;
  className?: string;
  /** The fields. */
  children: ReactNode;
};

/** One part of the Settings screen: its heading, its fields, what the last save said, and its own button. */
export function SettingsSection<Values extends object>({ title, note, what, several, form, submit, className, children }: SettingsSectionProps<Values>) {
  const id = useId();
  const { element, heading, attention, message, conflict, unsaved, busy, opening } = form;
  const saving = busy && !opening;
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    form.save();
  };
  return (
    <section aria-labelledby={id} className={className}>
      <h2 ref={heading} id={id} tabIndex={-1} className="type-studio-heading scroll-mt-4">
        {title}
      </h2>
      <p className="type-caption mt-1 max-w-(--container-form)">{note}</p>
      <form ref={element} onSubmit={onSubmit} noValidate className="mt-4 flex max-w-(--container-form) flex-col gap-5">
        {/* While their version is on its way the fields cannot be changed: a change would be lost under it. */}
        <div inert={opening} className="flex flex-col gap-5">
          {children}
        </div>
        {conflict ? (
          <div ref={attention} tabIndex={-1} role="group" aria-label="What needs attention">
            <TwoEditorsNotice what={what} several={several} by={conflict.by} at={conflict.at} dirty={unsaved} busy={busy} href="/studio/settings" onOpenTheirs={form.openTheirs} onSaveMine={() => form.save(true)} />
          </div>
        ) : null}
        <div>
          {/* Both lines are always here, so a screen reader hears them change. */}
          <p role="status" className={message?.tone === "success" ? "text-success" : undefined}>
            {message && message.tone !== "error" ? <span className="mb-3 block">{message.text}</span> : null}
          </p>
          <div role="alert" className="text-error">
            {message?.tone === "error" ? (
              <div className="mb-3">
                <p>{message.text}</p>
                {message.loggedOut ? <LoginLink /> : null}
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {/* Not switched off while it works: a button that is would drop keyboard focus. */}
            <Button type="submit" aria-disabled={busy || undefined} aria-busy={saving || undefined}>
              {saving ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
              {submit}
            </Button>
            {unsaved ? <StatusLabel tone={unsavedChanges.tone}>{unsavedChanges.label}</StatusLabel> : null}
          </div>
        </div>
      </form>
    </section>
  );
}
