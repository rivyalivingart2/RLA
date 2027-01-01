"use client";

import { LoaderCircle } from "lucide-react";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { CopyButton } from "@/components/site/copy-button";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import type { ActionState } from "@/features/staff/actions";
import { useQuestion, type Question } from "./confirm-dialog";
import { sentElsewhere } from "./sent-elsewhere";

type ActionFormProps = {
  action: (formData: FormData) => Promise<ActionState | void>;
  /** The text of the button. */
  submit: string;
  variant?: "primary" | "outline" | "ghost" | "danger";
  size?: "md" | "sm";
  className?: string;
  /** Empty the fields after a successful save (for "add a note"). */
  resetOnDone?: boolean;
  /**
   * For an action that opens another page once it is done. The fields are then
   * emptied: Next keeps the page that was left, and would show them filled in
   * as they were at the next visit.
   */
  opensPage?: boolean;
  /** Asked before sending, for actions that are hard to undo. */
  confirm?: Question;
  /** Keep the button in view at the bottom of the screen, for a form with a long list. */
  sticky?: boolean;
  children?: ReactNode;
};

/**
 * A Studio form: sends its fields to a server action, keeps what was typed if
 * the server refuses it, and shows the server's answer above the button.
 */
export function ActionForm({ action, submit, variant = "primary", size = "md", className, resetOnDone = false, opensPage = false, confirm, sticky = false, children }: ActionFormProps) {
  const [state, setState] = useState<ActionState>({});
  const [pending, start] = useTransition();
  const [ask, questionWindow] = useQuestion();

  const send = (form: HTMLFormElement, data: FormData) =>
    start(async () => {
      let result: ActionState;
      try {
        result = (await action(data)) ?? {};
      } catch (error) {
        const leaving = sentElsewhere(error);
        result = leaving ? {} : { error: "That could not be saved. Please try again." };
        if (leaving && opensPage) form.reset();
      }
      setState(result);
      if (result.done && resetOnDone) form.reset();
    });

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    if (confirm) ask(confirm, () => send(form, data));
    else send(form, data);
  };

  return (
    <>
      <form onSubmit={onSubmit} className={className}>
        {children}
        {state.error ? <Notice tone="error" title={state.error} /> : null}
        {state.done ? (
          <Notice tone="success" title={state.done}>
            {state.link ? (
              <span className="mt-2 flex flex-col items-start gap-2">
                <code className="break-all text-(length:--text-small)">{state.link}</code>
                <CopyButton text={state.link} label="Copy the link" copiedLabel="Copied" />
              </span>
            ) : null}
          </Notice>
        ) : null}
        <div className={sticky ? "sticky bottom-0 -mx-1 bg-background/95 px-1 py-3 backdrop-blur-sm" : undefined}>
          {/* Not switched off while it sends: a button that is would drop keyboard focus. */}
          <Button type="submit" variant={variant} size={size} aria-disabled={pending || undefined} aria-busy={pending || undefined}>
            {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
            {submit}
          </Button>
        </div>
      </form>
      {questionWindow}
    </>
  );
}
