"use client";

import { useRef, type ReactElement, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { useWindow } from "./editor-parts";

type ConfirmDialogProps = {
  /** The button that asks. It opens the question; nothing happens until the answer. */
  trigger: ReactElement;
  /** The question, such as "Discard the draft?". */
  title: string;
  /** What will happen, and what will not. Text only: it is drawn as one paragraph. */
  children: ReactNode;
  /** The button that goes ahead, named for what it does. */
  confirm: string;
  /** The button that changes nothing. Keyboard focus starts on it. */
  cancel: string;
  /** For an answer that throws work away. */
  danger?: boolean;
  /** True while the page waits for the server: the button then does nothing. */
  blocked?: boolean;
  /** False when there is nothing to lose just now: the button then goes ahead without asking. */
  ask?: boolean;
  onConfirm: () => void;
};

/**
 * Asks before something that is hard to take back. The safe answer comes
 * first and has keyboard focus when the question opens; Escape and the close
 * button also change nothing. Focus goes back to the button that asked,
 * unless the answer has already moved it somewhere else.
 */
export function ConfirmDialog({ trigger, title, children, confirm, cancel, danger = false, blocked = false, ask = true, onConfirm }: ConfirmDialogProps) {
  // A question left open is gone when the person comes back to the page.
  const [open, setOpen, life] = useWindow();
  const safe = useRef<HTMLButtonElement>(null);

  const onOpenChange = (next: boolean) => {
    if (next && blocked) return;
    if (next && !ask) onConfirm();
    else setOpen(next);
  };

  return (
    <Dialog key={life} open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        role="alertdialog"
        title={title}
        description={children}
        closeLabel="Close"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          safe.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          // The answer may already have moved focus to what it brought up (a notice, the top of a new version) while the question was closing. It stays there.
          const now = document.activeElement;
          if (now && now !== document.body) event.preventDefault();
        }}
      >
        <div className="flex flex-wrap gap-3">
          <Button ref={safe} variant="outline" size="sm" className="min-h-11" onClick={() => setOpen(false)}>
            {cancel}
          </Button>
          <Button
            variant={danger ? "danger" : "primary"}
            size="sm"
            className="min-h-11"
            onClick={() => {
              setOpen(false);
              onConfirm();
            }}
          >
            {confirm}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
