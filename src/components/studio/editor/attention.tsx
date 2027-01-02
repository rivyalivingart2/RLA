"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";
import { counted } from "@/components/studio/format";
import { noticeLink } from "@/components/studio/notice-link";
import { TwoEditorsNotice } from "@/components/studio/two-editors-notice";
import { Notice } from "@/components/ui/notice";
import { cn } from "@/lib/utils";
import { jumpTo } from "./editor-parts";
import type { Conflict, EditorState } from "./use-draft-editor";

/* What the editor shows under its bar when something needs the person's attention. */

/** What did not happen, for the actions that cannot go ahead over someone else's save. */
const notDone: Record<Exclude<Conflict["during"], "save">, string> = {
  publish: "Nothing was published.",
  discard: "The draft was not discarded.",
  restore: "Nothing was restored.",
};

type ConflictNoticeProps = {
  /** What was saved, as in "saved this product". */
  what: string;
  conflict: Conflict;
  /** True when this page holds changes that are not saved, which opening their version would lose. */
  dirty: boolean;
  busy: boolean;
  /** The address of this page, to look at their version in another tab. */
  href: string;
  onOpenTheirs: () => void;
  onSaveMine: () => void;
};

/** Two people edited the same record. Without children the notice speaks of a refused save, and also offers to save over theirs. */
export function ConflictNotice({ conflict: { by, at, during }, dirty, ...rest }: ConflictNoticeProps) {
  return (
    <TwoEditorsNotice by={by} at={at} dirty={dirty} {...rest}>
      {during === "save" ? null : (
        <p>
          {notDone[during]} Open their version to see what changed, then try again.
          {dirty ? " What you have changed on this page is not saved: to keep it instead, press Save draft." : null}
        </p>
      )}
    </TwoEditorsNotice>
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

/** A draft is saved that Studio cannot read, such as one from before a limit was lowered. Without this the page would show the record as if nobody had written anything. */
export function LostDraftNotice({ what, everPublished }: { what: string; everPublished: boolean }) {
  return (
    <Notice tone="warning" title="A draft was saved that this page cannot read any more">
      <p>
        What you see here is the {what} {everPublished ? "as it was published last" : "as it was first made"}, without that draft. Saving a draft from this page takes the place of the other one. To go on without it, press Discard draft. Until then the {what} cannot be published.
      </p>
    </Notice>
  );
}

/** Where a problem is pointed out: the part of the page it is about, and the id of that part's heading. */
type Places = Pick<EditorState<string>, "partOf" | "ids">;

/** The problems as a list. A problem that belongs to a part of the page is a link that goes there. */
function ProblemLines({ problems, places: { partOf, ids } }: { problems: string[]; places: Places }) {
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
export function Refusal({ title, problems, places }: { title: string; problems: string[]; places: Places }) {
  return (
    <Notice tone="error" title={title}>
      <ProblemLines problems={problems} places={places} />
    </Notice>
  );
}

/**
 * What is still missing before the record can be published, kept up to date
 * while the page is edited. Quiet until the owner presses Publish with
 * something missing. It is not announced as it changes: the bar says once
 * that publishing was refused, and keyboard focus is brought here.
 */
export function Checklist({ editor }: { editor: EditorState<string> }) {
  const { what, missing, owner, asked, unreadableDraft } = editor;
  const ownerLine: ReactNode = owner ? null : <p className="text-(length:--text-small) text-muted">Only the owner can publish. Save the draft, and the owner can publish it from this page.</p>;

  if (missing.length === 0) {
    // The page cannot see everything the server checks. While a refusal of the server stands above, or a draft it could not read, it does not say that nothing is missing.
    if (editor.refusal || unreadableDraft) return ownerLine;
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
        {loud ? `This ${what} cannot be published yet` : `Before this ${what} can be published`}
        <span className="font-normal text-muted">{counted(missing.length, "thing", "things")}</span>
      </p>
      {/* The height ends in the middle of a line of text, so a longer list is seen to go on. */}
      <div className={cn("max-h-72 overflow-y-auto", loud ? "text-foreground" : "text-muted")}>
        <ProblemLines problems={missing} places={editor} />
      </div>
      {ownerLine}
    </div>
  );
}
