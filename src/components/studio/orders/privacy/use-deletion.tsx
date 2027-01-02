"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { LoginLink } from "@/components/studio/login-link";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import { Notice } from "@/components/ui/notice";
import { usePageLeft } from "@/components/use-page-left";
import type { DeletionAnswer } from "@/features/orders/privacy-actions";
import { loginEnded } from "@/lib/auth/constants";
import { withWholeIds } from "./privacy-words";

/**
 * Sends a deletion and keeps its answer. What is deleted and what is not may
 * both be there; the keyboard goes to the answer, because the button that was
 * pressed stands under lines that are gone. Draw `answer` above the lists.
 */
export function useDeletion(send: (form: FormData) => Promise<DeletionAnswer>) {
  const [said, setSaid] = useState<DeletionAnswer>({});
  const [deleting, start] = useTransition();
  const place = useRef<HTMLDivElement>(null);
  const answered = Boolean(said.done || said.error);

  useEffect(() => {
    if (answered) place.current?.focus();
  }, [said, answered]);
  usePageLeft(() => setSaid({}));

  /** `gone` is told the database ids of what is deleted. */
  const remove = (form: FormData, gone: (ids: string[]) => void) =>
    start(async () => {
      let result: DeletionAnswer;
      try {
        result = await send(form);
      } catch (error) {
        result = sentElsewhere(error) ? {} : { error: "It is not certain that this went through. Reload the page to see what is still there." };
      }
      setSaid(result);
      gone(result.deleted ?? []);
    });

  const answer = (
    <div ref={place} tabIndex={-1} className={answered ? "mb-6 flex flex-col gap-2 wrap-anywhere" : undefined}>
      {said.done ? <Notice tone="success" title={withWholeIds(said.done)} /> : null}
      {said.error ? (
        <Notice tone="error" title={withWholeIds(said.error)}>
          {said.error === loginEnded ? <LoginLink /> : null}
        </Notice>
      ) : null}
    </div>
  );
  return { answer, deleting, remove };
}
