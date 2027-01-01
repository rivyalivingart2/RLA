"use client";

import type { ReactNode } from "react";
import { ConfirmDialog } from "@/components/studio/confirm-dialog";
import { dateTime } from "@/components/studio/format";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";

/** The look of a link inside a notice: underlined, and tall enough for a finger. */
export const noticeLink = "inline-flex min-h-11 items-center text-accent-strong underline underline-offset-4";

type TwoEditorsNoticeProps = {
  /** What was saved, as in "saved this product": a product, a picture, a video. */
  what: string;
  /** True when that is several things: "saved these contact details". */
  several?: boolean;
  /** Who saved it, and when (ISO time). Either may be unknown. */
  by: string;
  at: string;
  /** True when this page holds changes that are not saved, which opening their version would lose. */
  dirty: boolean;
  busy: boolean;
  /** The address of this page, to look at their version in another tab. */
  href: string;
  onOpenTheirs: () => void;
  onSaveMine: () => void;
  /** What to say when it was not a save that was refused. Their version is then the only way on. */
  children?: ReactNode;
};

/**
 * Two people edited the same thing. Says who saved and when, and what can be
 * done about it.
 *
 * A refused save offers two ways on: open their version, which is the safe
 * one and comes first, or save over it. Anything else that was refused, such
 * as publishing, offers only their version. Opening it puts their work in the
 * place of what is on this page, so with unsaved changes here the button
 * first says that they will be lost.
 */
export function TwoEditorsNotice({ what, several = false, by, at, dirty, busy, href, onOpenTheirs, onSaveMine, children }: TwoEditorsNoticeProps) {
  const who = by && by !== "someone" ? by : "Someone";
  const time = new Date(at);
  const when = Number.isNaN(time.getTime()) ? "" : ` on ${dateTime(time)},`;
  return (
    <Notice tone="warning" title={`${who} saved ${several ? "these" : "this"} ${what}${when} after you opened ${several ? "them" : "it"}.`}>
      {children ?? (
        <>
          <p>Your changes are not saved. Saving yours will replace their changes. Opening their version replaces what you have changed on this page.</p>
          <p>
            <a href={href} target="_blank" rel="noopener" className={noticeLink}>
              Look at their version in a new tab first
            </a>
          </p>
        </>
      )}
      <div className="mt-1 flex flex-wrap gap-3">
        <ConfirmDialog
          trigger={
            // With nothing to lose the button opens their version at once, so it does not announce a question.
            <Button variant="outline" size="sm" className="min-h-11" aria-disabled={busy || undefined} {...(dirty ? {} : { "aria-haspopup": undefined })}>
              Open their version
            </Button>
          }
          title="Open their version?"
          confirm="Open their version"
          cancel="Keep editing"
          danger
          blocked={busy}
          ask={dirty}
          onConfirm={onOpenTheirs}
        >
          Their version takes the place of this page. What you have changed here since your last save will be lost.
        </ConfirmDialog>
        {children ? null : (
          <Button variant="outline" size="sm" className="min-h-11" aria-disabled={busy || undefined} onClick={busy ? undefined : onSaveMine}>
            Save mine anyway
          </Button>
        )}
      </div>
    </Notice>
  );
}
