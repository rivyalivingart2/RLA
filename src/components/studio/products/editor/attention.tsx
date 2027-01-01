"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";
import { counted, dateTime } from "@/components/studio/format";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "./confirm-dialog";
import { jumpTo, partOf, type PartKey } from "./editor-doc";

/* What the editor shows under its bar when something needs the person's attention. */

/** The look of a link inside a notice: underlined, and tall enough for a finger. */
const noticeLink = "inline-flex min-h-11 items-center text-accent-strong underline underline-offset-4";

/** Someone else's save that got in first: who, when (ISO time), the version the server holds now, and which action met it. */
export type Conflict = { by: string; at: string; version: number; during: "save" | "publish" | "discard" | "restore" };

/** What did not happen, for the actions that cannot go ahead over someone else's save. */
const notDone: Record<Exclude<Conflict["during"], "save">, string> = {
  publish: "Nothing was published.",
  discard: "The draft was not discarded.",
  restore: "Nothing was restored.",
};

type ConflictNoticeProps = {
  conflict: Conflict;
  /** True when this page holds changes that are not saved, which opening their version would lose. */
  dirty: boolean;
  busy: boolean;
  /** The address of this page, to look at their version in another tab. */
  href: string;
  onOpenTheirs: () => void;
  onSaveMine: () => void;
};

/**
 * Two people edited the same product. Says who saved and when, and offers the
 * two ways on: open their version, which is the safe one and comes first, or
 * save over it. Neither happens without a clear press, and opening their
 * version asks once more when it would lose unsaved work.
 */
export function ConflictNotice({ conflict, dirty, busy, href, onOpenTheirs, onSaveMine }: ConflictNoticeProps) {
  const who = conflict.by && conflict.by !== "someone" ? conflict.by : "Someone";
  return (
    <Notice tone="warning" title={`${who} saved this product on ${dateTime(new Date(conflict.at))}, after you opened it.`}>
      {conflict.during === "save" ? (
        <p>Your changes are not saved. Saving yours will replace their changes. Opening their version replaces what you have changed on this page.</p>
      ) : (
        <p>{notDone[conflict.during]} Open their version to see what changed, then try again.</p>
      )}
      <p>
        <a href={href} target="_blank" rel="noopener" className={noticeLink}>
          Look at their version in a new tab first
        </a>
      </p>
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
          What you have changed on this page since your last save will be lost.
        </ConfirmDialog>
        {conflict.during === "save" ? (
          <Button variant="outline" size="sm" className="min-h-11" aria-disabled={busy || undefined} onClick={busy ? undefined : onSaveMine}>
            Save mine anyway
          </Button>
        ) : null}
      </div>
    </Notice>
  );
}

/**
 * Studio logs a person out after a time in which the browser asks it for
 * nothing, and typing asks for nothing. With unsaved changes on the page this
 * says when that time is near (stage 1: save now) and when it has passed
 * (stage 2: log in again in another tab first, or saving loses the changes).
 */
export function SessionNotice({ stage, idleMinutes }: { stage: 1 | 2; idleMinutes: number }) {
  if (stage === 1) {
    return (
      <Notice tone="warning" title="Save the draft soon">
        <p>
          Studio logs you out after {idleMinutes} minutes in which nothing is saved or opened, and changes that are not saved by then are lost. Most of that time has passed since this page last saved or loaded.
        </p>
      </Notice>
    );
  }
  return (
    <Notice tone="warning" title="You may have been logged out">
      <p>
        Nothing was saved or opened from this page for about {idleMinutes} minutes, and Studio logs out after that long. If you are logged out, saving now takes you to the login page and what you changed here is lost.
      </p>
      <p>To keep it, open Studio in a new tab and log in there if it asks. Then come back to this tab and save the draft.</p>
      <p>
        <a href="/studio" target="_blank" rel="noopener" className={noticeLink}>
          Open Studio in a new tab
        </a>
      </p>
    </Notice>
  );
}

/** The problems as a list. A problem that belongs to a part of the page is a link that goes there. */
function ProblemLines({ problems, ids }: { problems: string[]; ids: Record<PartKey, string> }) {
  return (
    <ul role="list">
      {problems.map((problem) => {
        const part = partOf(problem);
        return (
          <li key={problem}>
            {part ? (
              <a
                href={`#${ids[part]}`}
                onClick={(event) => {
                  event.preventDefault();
                  jumpTo(ids[part]);
                }}
                className="flex min-h-11 items-center py-1 underline-offset-4 hover:underline"
              >
                {problem}
              </a>
            ) : (
              <span className="flex min-h-11 items-center py-1">{problem}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** What the server, or the check before sending, would not take: said at once, and listed. */
export function Refusal({ title, problems, ids }: { title: string; problems: string[]; ids: Record<PartKey, string> }) {
  return (
    <Notice tone="error" title={title}>
      <ProblemLines problems={problems} ids={ids} />
    </Notice>
  );
}

type ChecklistProps = {
  /** Everything that stops the product from being published, as it stands on the page right now. */
  missing: string[];
  ids: Record<PartKey, string>;
  owner: boolean;
  /** True once the owner has pressed Publish with something missing: the list then stands out. */
  asked: boolean;
  /** True while a refusal from the server is shown above. The page cannot see everything the server checks, so it does not say then that nothing is missing. */
  refused: boolean;
};

/**
 * What is still missing before the product can be published, kept up to date
 * while the page is edited. Quiet until the owner presses Publish with
 * something missing. It is not announced as it changes: the bar says once
 * that publishing was refused, and keyboard focus is brought here.
 */
export function Checklist({ missing, ids, owner, asked, refused }: ChecklistProps) {
  const ownerLine: ReactNode = owner ? null : <p className="text-(length:--text-small) text-muted">Only the owner can publish. Save the draft, and the owner can publish it from this page.</p>;

  if (missing.length === 0) {
    if (refused) return ownerLine;
    return (
      <div className="flex flex-col gap-1">
        <p className="flex items-center gap-2 text-(length:--text-small) text-muted">
          <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-success" />
          Nothing is missing for publishing.
        </p>
        {ownerLine}
      </div>
    );
  }

  const loud = asked && owner;
  return (
    <div className={cn("flex flex-col gap-1 rounded-(--radius-card) p-3 text-(length:--text-small)", loud ? "bg-error-tint" : "border border-line")}>
      <p className={cn("flex flex-wrap items-center gap-x-2 font-semibold", loud && "text-error")}>
        {loud ? <CircleAlert aria-hidden="true" className="size-4 shrink-0" /> : null}
        {loud ? "This product cannot be published yet" : "Before this product can be published"}
        <span className="font-normal text-muted">{counted(missing.length, "thing", "things")}</span>
      </p>
      <div className={cn("max-h-64 overflow-y-auto", loud ? "text-foreground" : "text-muted")}>
        <ProblemLines problems={missing} ids={ids} />
      </div>
      {ownerLine}
    </div>
  );
}
