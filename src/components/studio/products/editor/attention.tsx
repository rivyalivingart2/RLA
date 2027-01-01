"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";
import { ConfirmDialog } from "@/components/studio/confirm-dialog";
import { counted, dateTime } from "@/components/studio/format";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { cn } from "@/lib/utils";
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
 * Two people edited the same product. Says who saved and when, and what can
 * be done about it.
 *
 * A refused save offers two ways on: open their version, which is the safe
 * one and comes first, or save over it. Anything else that was refused, such
 * as publishing, offers only their version. Opening it puts their work in the
 * place of what is on this page, so with unsaved changes here the button
 * first says that they will be lost.
 */
export function ConflictNotice({ conflict, dirty, busy, href, onOpenTheirs, onSaveMine }: ConflictNoticeProps) {
  const who = conflict.by && conflict.by !== "someone" ? conflict.by : "Someone";
  return (
    <Notice tone="warning" title={`${who} saved this product on ${dateTime(new Date(conflict.at))}, after you opened it.`}>
      {conflict.during === "save" ? (
        <>
          <p>Your changes are not saved. Saving yours will replace their changes. Opening their version replaces what you have changed on this page.</p>
          <p>
            <a href={href} target="_blank" rel="noopener" className={noticeLink}>
              Look at their version in a new tab first
            </a>
          </p>
        </>
      ) : (
        <p>
          {notDone[conflict.during]} Open their version to see what changed, then try again.
          {dirty ? " What you have changed on this page is not saved: to keep it instead, press Save draft." : null}
        </p>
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
 * (stage 2). "ended" is for when the server has answered that the login is
 * over, for whatever reason. The page keeps what was typed in each case.
 */
export function SessionNotice({ stage, idleMinutes }: { stage: 1 | 2 | "ended"; idleMinutes: number }) {
  if (stage === 1) {
    return (
      <Notice tone="warning" title="Save the draft soon">
        <p>
          Studio logs you out after {idleMinutes} minutes in which nothing is saved or opened, and you then have to log in again before you can save. Most of that time has passed since this page last saved or loaded.
        </p>
      </Notice>
    );
  }
  return (
    <Notice tone="warning" title={stage === "ended" ? "Your login has ended" : "You may have been logged out"}>
      {stage === "ended" ? (
        <p>Nothing was saved or changed just now. What you typed is still on this page.</p>
      ) : (
        <p>Nothing was saved or opened from this page for about {idleMinutes} minutes, and Studio logs out after that long. What you changed here is not saved, but it is still on this page.</p>
      )}
      <p>Open Studio in a new tab and log in there{stage === "ended" ? "" : " if it asks"}. Then come back to this tab and {stage === "ended" ? "press the button again" : "save the draft"}.</p>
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
      {problems.map((problem, index) => {
        const part = partOf(problem);
        return (
          // By its place: should two problems ever read the same, neither line may stay behind when one is solved.
          <li key={index}>
            {part ? (
              <a
                href={`#${ids[part]}`}
                onClick={(event) => {
                  event.preventDefault();
                  jumpTo(ids[part]);
                }}
                className="flex min-h-11 items-center py-1 underline decoration-line-strong underline-offset-4 transition-colors duration-(--duration-micro) hover:text-accent-strong hover:decoration-current"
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
      {/* The height ends in the middle of a line of text, so a longer list is seen to go on. */}
      <div className={cn("max-h-72 overflow-y-auto", loud ? "text-foreground" : "text-muted")}>
        <ProblemLines problems={missing} ids={ids} />
      </div>
      {ownerLine}
    </div>
  );
}
