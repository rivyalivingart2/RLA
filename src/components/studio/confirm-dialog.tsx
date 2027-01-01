"use client";

import { useCallback, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { useWindow } from "./use-window";

/*
 * The one way Studio asks "are you sure" before something that is hard to take
 * back. The safe answer comes first and has keyboard focus when the question
 * opens; Escape and the close button also change nothing.
 *
 * - <ConfirmDialog> is for a button that always asks the same question.
 * - useQuestion() is for a question that depends on what is being sent, such as
 *   how many of the ticked products are on the website.
 */

export type Question = {
  /** The question, such as "Discard the draft?". */
  title: string;
  /** What will happen, and what will not. Text only: it is drawn as one paragraph. */
  text: ReactNode;
  /** The button that goes ahead, named for what it does. */
  confirm: string;
  /** The button that changes nothing. Keyboard focus starts on it. */
  cancel: string;
  /** For an answer that throws work away. */
  danger?: boolean;
};

/**
 * True when nothing on the page has keyboard focus, because what had it is
 * gone, or is a question that is just closing. Only then may an answer take
 * the focus; otherwise it would pull it away from where the person is.
 */
export function focusIsLost(): boolean {
  const now = document.activeElement;
  return now === null || now === document.body || now.closest("[role=alertdialog][data-state=closed]") !== null;
}

type QuestionContentProps = Question & {
  /** False while the window fades out. A second press of the answer, as in a double click, then does nothing. */
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  onCloseAutoFocus: (event: Event) => void;
};

/** The window itself, the same wherever it is asked from. */
function QuestionContent({ title, text, confirm, cancel, danger = false, open, onCancel, onConfirm, onCloseAutoFocus }: QuestionContentProps) {
  const safe = useRef<HTMLButtonElement>(null);
  return (
    <DialogContent
      role="alertdialog"
      title={title}
      description={text}
      closeLabel="Close"
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        safe.current?.focus();
      }}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      {/* On a phone the buttons fill the width, side by side or one above the other. */}
      <div className="flex flex-wrap gap-3 max-sm:*:grow">
        <Button ref={safe} variant="outline" size="sm" className="min-h-11" onClick={onCancel}>
          {cancel}
        </Button>
        <Button variant={danger ? "danger" : "primary"} size="sm" className="min-h-11" onClick={open ? onConfirm : undefined}>
          {confirm}
        </Button>
      </div>
    </DialogContent>
  );
}

type ConfirmDialogProps = Omit<Question, "text"> & {
  /** The button that asks. It opens the question; nothing happens until the answer. */
  trigger: ReactElement;
  /** What will happen, and what will not. Text only: it is drawn as one paragraph. */
  children: ReactNode;
  /** True while the page waits for the server: the button then does nothing. */
  blocked?: boolean;
  /** False when there is nothing to lose just now: the button then goes ahead without asking. */
  ask?: boolean;
  onConfirm: () => void;
};

/**
 * A button that asks before it does something. Focus goes back to the button,
 * unless the answer has already moved it somewhere else.
 */
export function ConfirmDialog({ trigger, children, blocked = false, ask = true, onConfirm, ...question }: ConfirmDialogProps) {
  // A question left open is gone when the person comes back to the page.
  const [open, setOpen, life] = useWindow();

  const onOpenChange = (next: boolean) => {
    if (next && blocked) return;
    if (next && !ask) onConfirm();
    else setOpen(next);
  };

  return (
    <Dialog key={life} open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <QuestionContent
        {...question}
        text={children}
        open={open}
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false);
          onConfirm();
        }}
        onCloseAutoFocus={(event) => {
          // The answer may already have moved focus to what it brought up (a notice, the top of a new version) while the question was closing. It stays there.
          if (!focusIsLost()) event.preventDefault();
        }}
      />
    </Dialog>
  );
}

/**
 * A question asked from the middle of something, such as sending a form.
 * `ask(question, goAhead)` opens it and calls `goAhead` only for a yes; it is
 * the same function at every drawing. Draw the returned window anywhere in the
 * component; closed, it takes no room.
 */
export function useQuestion(): [ask: (question: Question, goAhead: () => void) => void, questionWindow: ReactNode] {
  const [open, setOpen, life] = useWindow();
  const [asked, setAsked] = useState<{ question: Question; goAhead: () => void } | null>(null);
  /** What had keyboard focus when the question was asked. It gets it back. */
  const pressed = useRef<HTMLElement | null>(null);

  const ask = useCallback(
    (question: Question, goAhead: () => void) => {
      pressed.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setAsked({ question, goAhead });
      setOpen(true);
    },
    [setOpen],
  );

  const questionWindow = (
    <Dialog key={life} open={open} onOpenChange={setOpen}>
      {asked ? (
        <QuestionContent
          {...asked.question}
          open={open}
          onCancel={() => setOpen(false)}
          onConfirm={() => {
            setOpen(false);
            asked.goAhead();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (focusIsLost()) pressed.current?.focus();
          }}
        />
      ) : null}
    </Dialog>
  );
  return [ask, questionWindow];
}
