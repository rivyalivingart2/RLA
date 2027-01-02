"use client";

import { LoaderCircle } from "lucide-react";
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/studio/confirm-dialog";
import { SaidLine } from "@/components/studio/said-line";
import { useRowAction, useSaid } from "@/components/studio/use-arranged";
import { Button } from "@/components/ui/button";
import { usePageLeft } from "@/components/use-page-left";
import { deleteReviewAction } from "@/features/reviews/studio-actions";

/** What the button of a review tells the list around it: a deleted review takes its own button and its answer with it. */
const Deleting = createContext<{ doing: string | null; remove: (reviewId: string) => void } | null>(null);

/** Around the list of reviews. What came of a deletion is said above the list, and the keyboard goes there. */
export function ReviewDeletions({ children }: { children: ReactNode }) {
  const [said, say] = useSaid();
  const { doing, run } = useRowAction(say);
  const line = useRef<HTMLDivElement>(null);
  const answered = said.tone !== "quiet" && said.text !== "";
  useEffect(() => {
    if (answered) line.current?.focus();
  }, [said.id, answered]);
  usePageLeft(() => say({ tone: "quiet", text: "" }));

  const remove = (reviewId: string) =>
    run(reviewId, () => {
      const form = new FormData();
      form.set("reviewId", reviewId);
      return deleteReviewAction(form);
    });
  return (
    <Deleting value={{ doing, remove }}>
      <div ref={line} tabIndex={-1}>
        <SaidLine said={said} />
      </div>
      {children}
    </Deleting>
  );
}

/** Deletes a hidden review for good, for a customer who asks. `author` tells its button from the others. */
export function DeleteReview({ reviewId, author }: { reviewId: string; author: string }) {
  const list = useContext(Deleting);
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
      onConfirm={() => list.remove(reviewId)}
    >
      The words, the name, the stars and the photo go. This cannot be undone. It is off the website already, also if you keep it. One line stays in the activity log: that a hidden review was deleted, when, and your name.
    </ConfirmDialog>
  );
}
