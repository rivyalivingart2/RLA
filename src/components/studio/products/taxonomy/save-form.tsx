"use client";

import { LoaderCircle } from "lucide-react";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Notice, StatusLabel } from "@/components/ui/notice";
import type { ActionState } from "@/features/staff/actions";
import { cn } from "@/lib/utils";

type SaveOptions = {
  /** A question to ask first, for a save that takes something off the website. Nothing is sent when the answer is no. */
  ask?: (data: FormData) => string | undefined;
  /** Called once the server has taken the save. */
  done?: (data: FormData, answer: ActionState) => void;
  /** Empty the fields after a save, for a form that adds something. */
  reset?: boolean;
};

/** True when a field of the form no longer holds what was last saved. */
function differs(form: HTMLFormElement): boolean {
  return Array.from(form.elements).some((control) => {
    if (control instanceof HTMLInputElement) return control.type === "checkbox" ? control.checked !== control.defaultChecked : control.value !== control.defaultValue;
    if (control instanceof HTMLTextAreaElement) return control.value !== control.defaultValue;
    if (control instanceof HTMLSelectElement) return Array.from(control.options).some((option) => option.selected !== option.defaultSelected);
    return false;
  });
}

/** True when the form still holds exactly what was sent, so nothing was typed or ticked while the save was on its way. */
const holds = (form: HTMLFormElement, sent: FormData) => JSON.stringify(Array.from(new FormData(form))) === JSON.stringify(Array.from(sent));

/** Takes the spaces off the ends of each text, as the server does when it saves, so the fields show what was saved. */
function trimTexts(form: HTMLFormElement) {
  for (const control of Array.from(form.elements)) {
    if ((control instanceof HTMLInputElement && control.type === "text") || control instanceof HTMLTextAreaElement) control.value = control.value.trim();
  }
}

/**
 * What every form on this screen needs. It sends its fields to a server
 * action, keeps what was typed when the server refuses the save, holds the
 * server's answer, and knows whether a field differs from what was last saved.
 * Spread `form` onto the <form> element.
 */
export function useSaveForm(action: (data: FormData) => Promise<ActionState>, { ask, done, reset = false }: SaveOptions = {}) {
  const [answer, setAnswer] = useState<ActionState>({});
  const [changed, setChanged] = useState(false);
  const [saving, startSaving] = useTransition();

  const onChange = (event: FormEvent<HTMLFormElement>) => {
    setChanged(differs(event.currentTarget));
    // An answer is about what was sent. Once a field changes it no longer describes the form.
    setAnswer((current) => (current.done || current.error ? {} : current));
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const question = ask?.(data);
    if (question && !window.confirm(question)) return;
    startSaving(async () => {
      let result: ActionState;
      try {
        result = (await action(data)) ?? {};
      } catch {
        result = { error: "That could not be saved. Please try again." };
      }
      setAnswer(result);
      if (!result.done) return;
      // The fields now hold what was saved, unless something was typed while the save was on its way: that is left alone, and still marked.
      const untouched = holds(form, data);
      if (untouched && reset) form.reset();
      if (untouched && !reset) trimTexts(form);
      setChanged(!untouched);
      done?.(data, result);
    });
  };

  return { answer, changed, saving, form: { onSubmit, onChange, noValidate: true } };
}

type SaveButtonProps = {
  saving: boolean;
  variant?: "primary" | "outline";
  /** What a screen reader calls the button where the page has many alike, such as "Save Tables". It must start with the words on the button. */
  label?: string;
  /** The id of a line that says more about the button, such as "Not saved yet". */
  describedBy?: string;
  className?: string;
  children?: ReactNode;
};

/**
 * The button that sends a form. While the save is on its way it shows a
 * spinner and takes no more presses, but it is not disabled: a disabled
 * button would drop keyboard focus.
 */
export function SaveButton({ saving, variant = "primary", label, describedBy, className, children = "Save" }: SaveButtonProps) {
  return (
    <Button
      type="submit"
      variant={variant}
      size="sm"
      className={cn("min-h-11 gap-2 px-3", className)}
      aria-label={label}
      aria-disabled={saving || undefined}
      aria-busy={saving || undefined}
      aria-describedby={describedBy}
    >
      {saving ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
      {children}
    </Button>
  );
}

/**
 * The server's answer to a save. A success is read out when the screen reader
 * is free, from a region that is always there; a refusal is read out at once.
 */
export function SaveAnswer({ answer, className }: { answer: ActionState; className?: string }) {
  return (
    <>
      <div aria-live="polite">{answer.done ? <Notice tone="success" title={answer.done} className={cn("p-3", className)} /> : null}</div>
      {answer.error ? <Notice tone="error" title={answer.error} className={cn("p-3", className)} /> : null}
    </>
  );
}

/** Marks a form whose fields differ from what was last saved. */
export function NotSavedYet({ id }: { id?: string }) {
  return (
    <span id={id}>
      <StatusLabel tone="warning">Not saved yet</StatusLabel>
    </span>
  );
}
