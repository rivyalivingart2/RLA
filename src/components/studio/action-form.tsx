"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { CopyButton } from "@/components/site/copy-button";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import type { ActionState } from "@/features/staff/actions";

type ActionFormProps = {
  action: (formData: FormData) => Promise<ActionState | void>;
  /** The text of the button. */
  submit: string;
  variant?: "primary" | "outline" | "ghost" | "danger";
  size?: "md" | "sm";
  className?: string;
  /** Empty the fields after a successful save (for "add a note"). */
  resetOnDone?: boolean;
  /** Asked before sending, for actions that are hard to undo. */
  confirm?: string;
  /** Keep the button in view at the bottom of the screen, for a form with a long list. */
  sticky?: boolean;
  children?: ReactNode;
};

/**
 * A Studio form: sends its fields to a server action, keeps what was typed if
 * the server refuses it, and shows the server's answer above the button.
 */
export function ActionForm({ action, submit, variant = "primary", size = "md", className, resetOnDone = false, confirm, sticky = false, children }: ActionFormProps) {
  const [state, setState] = useState<ActionState>({});
  const [pending, start] = useTransition();

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (confirm && !window.confirm(confirm)) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    start(async () => {
      let result: ActionState;
      try {
        result = (await action(data)) ?? {};
      } catch {
        result = { error: "That could not be saved. Please try again." };
      }
      setState(result);
      if (result.done && resetOnDone) form.reset();
    });
  };

  return (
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
        <Button type="submit" variant={variant} size={size} loading={pending}>
          {submit}
        </Button>
      </div>
    </form>
  );
}
