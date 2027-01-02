"use client";

import { LoaderCircle } from "lucide-react";
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { ConfirmDialog, focusIsLost } from "@/components/studio/confirm-dialog";
import { SaidLine } from "@/components/studio/said-line";
import { useRowAction, useSaid } from "@/components/studio/use-arranged";
import { Button } from "@/components/ui/button";
import { usePageLeft } from "@/components/use-page-left";
import type { ActionState } from "@/features/staff/actions";
import { deleteReviewAction, setReviewStatusAction } from "@/features/reviews/studio-actions";
import { cn } from "@/lib/utils";

type Changes = { /** The review whose button waits for the server. */ doing: string | null; send: (reviewId: string, action: (form: FormData) => Promise<ActionState>, status?: string) => void };

/** What the buttons of a review tell the list around it. A review that is deleted, or has another status than the chosen one, takes its buttons and their answer with it. */
const InList = createContext<Changes | null>(null);

/** Around the list of reviews. What came of a change stands above the list, and stays in view far down a long one. */
export function ReviewChanges({ children }: { children: ReactNode }) {
  const [said, say] = useSaid();
  const { doing, run } = useRowAction(say);
  const line = useRef<HTMLDivElement>(null);
  /** The last answer after which the keyboard was helped on. */
  const helped = useRef(0);
  const answered = said.tone !== "quiet" && said.text !== "";
  // After every drawing: the list with the change in it comes a moment after the answer, and may lack the button that was pressed.
  useEffect(() => {
    if (!answered || helped.current === said.id || !focusIsLost()) return;
    helped.current = said.id;
    line.current?.focus({ preventScroll: true });
  });
  usePageLeft(() => say({ tone: "quiet", text: "" }));

  const send: Changes["send"] = (reviewId, action, status) =>
    run(reviewId, () => {
      const form = new FormData();
      form.set("reviewId", reviewId);
      if (status) form.set("status", status);
      return action(form);
    });
  return (
    <InList value={{ doing, send }}>
      <div ref={line} tabIndex={-1} className={cn("pt-3 pb-1", answered && "sticky top-0 z-(--z-raised) -mx-1 bg-background px-1")}>
        <SaidLine said={said} />
      </div>
      {children}
    </InList>
  );
}

/** Shows a review on its product page, or takes it off. `author` tells its button from the others. */
export function ReviewStatusButton({ reviewId, author, to }: { reviewId: string; author: string; to: "approved" | "hidden" }) {
  const list = useContext(InList);
  if (!list) return null;
  const mine = list.doing === reviewId;
  return (
    <Button
      variant={to === "approved" ? "primary" : "outline"}
      size="sm"
      className="min-h-11"
      aria-disabled={list.doing !== null || undefined}
      aria-busy={mine || undefined}
      onClick={list.doing === null ? () => list.send(reviewId, setReviewStatusAction, to) : undefined}
    >
      {to === "approved" ? "Approve" : "Hide"}
      <span className="sr-only">: the review by {author}</span>
    </Button>
  );
}

/** Deletes a hidden review for good, for a customer who asks. */
export function DeleteReview({ reviewId, author }: { reviewId: string; author: string }) {
  const list = useContext(InList);
  if (!list) return null;
  const mine = list.doing === reviewId;
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" size="sm" className="min-h-11 text-error" aria-disabled={list.doing !== null || undefined} aria-busy={mine || undefined}>
          {mine ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
          Delete for good
          <span className="sr-only">: the review by {author}</span>
        </Button>
      }
      title="Delete this review for good?"
      confirm="Delete for good"
      cancel="Keep it"
      danger
      blocked={list.doing !== null}
      onConfirm={() => list.send(reviewId, deleteReviewAction)}
    >
      The words, the name, the stars and the photo go. This cannot be undone. It is off the website already, also if you keep it. One line stays in the activity log: that a hidden review was deleted, when, and your name.
    </ConfirmDialog>
  );
}
