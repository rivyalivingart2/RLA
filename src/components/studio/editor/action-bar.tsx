"use client";

import { ChevronUp, LoaderCircle } from "lucide-react";
import { useId, useLayoutEffect, useState, type ReactElement } from "react";
import { ConfirmDialog } from "@/components/studio/confirm-dialog";
import { withoutEnd } from "@/components/studio/format";
import { StickyBar } from "@/components/studio/sticky-bar";
import { Button } from "@/components/ui/button";
import { StatusLabel } from "@/components/ui/notice";
import { cn } from "@/lib/utils";
import { statusDisplay, unpublishedChanges, unsavedChanges } from "../status";
import { smallButton } from "./editor-parts";
import type { Doing, EditorState } from "./use-draft-editor";

type ActionBarProps = {
  editor: EditorState<string>;
  /** The record's English name as it was last published: hiding and showing are about that version, not about the draft. */
  name: string;
  /** Null where there is no preview of its own. */
  previewHref: string | null;
  /** What hiding does to visitors, for the question before it. */
  hideText: string;
};

/**
 * The editor's one bar of actions. It stays in view: at the bottom of the
 * screen on a phone, at the top of the main column on a wider screen. It shows
 * the record's status, whether a draft waits and whether anything is
 * unsaved, and it says what the last action did.
 *
 * On a phone only Save draft and Publish are always shown. "More" opens the
 * rest, so the bar leaves room for the page.
 */
export function ActionBar({ editor, name, previewHref, hideText }: ActionBarProps) {
  const { what, status, offWebsite, draft, unreadableDraft, dirty, busy, doing, message, setStatus } = editor;
  const [more, setMore] = useState(false);
  const moreId = useId();
  // The opened "More" is closed when the page is left, so coming back shows the short bar.
  useLayoutEffect(() => () => setMore(false), []);

  const { label, tone } = statusDisplay[status];
  const called = withoutEnd(name);
  /** True while the record is on the website, or would be if nothing around it were hidden. */
  const shown = status === "published";
  /** Where the page goes when the draft is discarded. What was published may be hidden now, be a draft again, or be off the website for another reason: visitors then see nothing of it. */
  const backTo = !editor.everPublished
    ? `The page goes back to the ${what} as it was first made.`
    : shown && !offWebsite
      ? "The page goes back to the published version, which visitors keep seeing."
      : "The page goes back to the version that was published last.";
  /** A button of the bar. While the editor waits for the server it stays where it is, keeps keyboard focus and does nothing. */
  const action = (text: string, job: Doing, onClick: (() => void) | undefined, variant: "primary" | "outline" | "ghost" = "outline"): ReactElement => (
    <Button variant={variant} size="sm" className="min-h-11" aria-disabled={busy || undefined} aria-busy={doing === job || undefined} onClick={busy ? undefined : onClick}>
      {doing === job ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
      {text}
    </Button>
  );

  return (
    <StickyBar
      role="region"
      aria-label="Save and publish"
      className={cn(
        "sticky bottom-0 z-(--z-header) order-last -mx-4 flex flex-col gap-2 border-t border-line bg-background/95 px-4 py-3 backdrop-blur-sm sm:-mx-8 sm:px-8",
        // From 768 px it reaches a little past the column, or the edge of the field under it would be seen at both its sides.
        "md:top-0 md:bottom-auto md:order-none md:-mx-1 md:border-t-0 md:border-b md:px-1",
        // A phone held sideways has no height to spare: the bar then stays at the top of the page.
        "md:[@media(max-height:30rem)]:static",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <StatusLabel tone={tone}>{label}</StatusLabel>
        {draft ? <StatusLabel tone={unpublishedChanges.tone}>{unpublishedChanges.label}</StatusLabel> : null}
        {dirty ? <StatusLabel tone={unsavedChanges.tone}>{unsavedChanges.label}</StatusLabel> : null}
        {draft ? (
          <span className={cn("text-(length:--text-small) text-muted md:inline", more ? "inline" : "hidden")}>
            Draft saved by {draft.savedBy || "someone"} on {draft.savedOn}
          </span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {action("Save draft", "save", editor.save, "primary")}
        {editor.owner ? action("Publish", "publish", editor.publish) : null}
        <button type="button" aria-expanded={more} aria-controls={moreId} onClick={() => setMore(!more)} className={cn(smallButton("ghost"), "md:hidden")}>
          More
          <ChevronUp aria-hidden="true" className={cn("transition-transform duration-(--duration-micro)", more && "rotate-180")} />
        </button>
        <div id={moreId} className={cn("flex-wrap items-center gap-2 md:flex md:basis-auto", more ? "flex basis-full" : "hidden")}>
          {previewHref === null ? null : (
            <a
              href={previewHref}
              target="_blank"
              rel="noopener"
              onClick={(event) => {
                if (!dirty) return;
                event.preventDefault();
                editor.previewRefused();
              }}
              className={smallButton("ghost")}
            >
              Preview
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
          {/* One question for both ways, so the button stays the same button, and keeps keyboard focus, when the status changes. */}
          {setStatus && status !== "draft" ? (
            <ConfirmDialog
              trigger={action(shown ? "Hide" : "Show again", "status", undefined, "ghost")}
              title={shown ? `Hide ${called}?` : `Show ${called} on the website again?`}
              confirm={shown ? `Hide the ${what}` : "Show it again"}
              cancel={shown ? "Keep it on the website" : "Keep it hidden"}
              blocked={busy}
              onConfirm={() => setStatus(shown ? "hidden" : "published")}
            >
              {shown
                ? hideText
                : `Visitors will see the version that was published last.${draft ? " The unpublished changes stay a draft." : ""}`}
            </ConfirmDialog>
          ) : null}
          {draft || unreadableDraft ? (
            <ConfirmDialog trigger={action("Discard draft", "discard", undefined, "ghost")} title="Discard the draft?" confirm="Discard the draft" cancel="Keep the draft" danger blocked={busy} onConfirm={editor.discard}>
              The saved draft is thrown away{dirty ? ", together with what you have changed on this page since" : ""}. {backTo}
            </ConfirmDialog>
          ) : null}
        </div>
      </div>

      {/* Both lines are always here, so a screen reader hears them change. Empty, they take no room on a phone. */}
      <div className={cn("order-first text-(length:--text-small) md:order-none md:mb-0 md:min-h-5", !message && "-mb-2")}>
        <p role="status" className={message?.tone === "success" ? "text-success" : "text-foreground"}>
          {message && message.tone !== "error" ? <span key={message.id}>{message.text}</span> : null}
        </p>
        <p role="alert" className="text-error">
          {message?.tone === "error" ? <span key={message.id}>{message.text}</span> : null}
        </p>
      </div>
    </StickyBar>
  );
}
