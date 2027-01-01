"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { Breadcrumbs } from "@/components/studio/breadcrumbs";
import { ConfirmDialog } from "@/components/studio/confirm-dialog";
import { LeaveGuard } from "@/components/studio/leave-guard";
import { Button } from "@/components/ui/button";
import { ActionBar } from "./action-bar";
import { Checklist, ConflictNotice, LostDraftNotice, Refusal, SessionNotice } from "./attention";
import type { EditorRevision } from "./draft-doc";
import { OnThisPage } from "./editor-parts";
import { HistoryList } from "./history-list";
import type { EditorState } from "./use-draft-editor";

type EditorFrameProps = {
  /** What `useDraftEditor` gave. */
  editor: EditorState<string>;
  /** The pages above this one: Journal. The record itself is added at the end. */
  trail: { label: string; href: string }[];
  /** The record's English name as it stands on the page, or words for one without a name. */
  title: string;
  /** Its English name as it was last published, for the questions before hiding and showing. The title when left out. */
  name?: string;
  /** Short facts under the title, such as a product's reference. */
  facts?: ReactNode;
  /** The address of this page in Studio. */
  href: string;
  /** Where the preview opens. Left out, it is this page's address and `/preview`. Null where the page itself shows how the record looks. */
  previewHref?: string | null;
  /** The record's page on the website, for a link while visitors can open it. */
  websiteHref?: string;
  /** What hiding does to visitors. Left out, it speaks of a page that will not open. */
  hideText?: string;
  /** What deleting does. Left out, it speaks of a page that will not open. */
  deleteText?: string;
  /** True where nothing of the record is kept, also not its history. The question then says "for good". */
  forGood?: boolean;
  /** The latest published versions, newest first, and how many the page is given at most. */
  revisions: EditorRevision[];
  revisionLimit: number;
  /** The fields, as one `<Section>` for each part. */
  children: ReactNode;
};

/**
 * What stands around the fields of every Studio editor: the trail and the
 * title, the bar of actions, what needs attention, the list of the page's
 * parts, the history, deleting where that can be done, and the question before
 * leaving with something unsaved. See `use-draft-editor.ts` for an example.
 */
export function EditorFrame({
  editor,
  trail,
  title,
  name,
  facts,
  href,
  previewHref = `${href}/preview`,
  websiteHref,
  hideText = "Its page will not open for visitors any more. Nothing is deleted: you can show it again at any time.",
  deleteText = "Its page will not open for visitors any more, and it leaves every list. This cannot be undone.",
  forGood = false,
  revisions,
  revisionLimit,
  children,
}: EditorFrameProps) {
  const { what, status, offWebsite, parts, partOf, ids, conflict, refusal, session, idleMinutes, dirty, busy, doing, remove, focusAsk } = editor;
  const heading = useRef<HTMLHeadingElement>(null);
  const attention = useRef<HTMLDivElement>(null);
  const focused = useRef(0);

  // Once for each asking, also when the page is shown again after being out of sight.
  useEffect(() => {
    if (!focusAsk || focused.current === focusAsk.id) return;
    focused.current = focusAsk.id;
    (focusAsk.target === "heading" ? heading : attention).current?.focus();
  }, [focusAsk]);

  const todo: Record<string, number> = {};
  for (const problem of editor.missing) {
    const part = partOf(problem);
    if (part) todo[part] = (todo[part] ?? 0) + 1;
  }

  return (
    <div>
      <Breadcrumbs items={[...trail, { label: title }]} />
      <header className="mb-4">
        <h1 ref={heading} tabIndex={-1} className="type-h3 wrap-anywhere">
          {title}
        </h1>
        <p className="mt-1 flex flex-wrap items-center gap-x-4 text-(length:--text-small) text-muted">
          {facts}
          {status === "published" && offWebsite ? <span className="text-warning">Not on the website: {offWebsite}.</span> : null}
          {status === "published" && !offWebsite && websiteHref ? (
            <a href={websiteHref} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center text-accent-strong underline underline-offset-4">
              See it on the website
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : null}
        </p>
      </header>

      <div className="xl:flex xl:items-start xl:gap-10">
        <OnThisPage parts={[...parts, { key: "history", title: "History" }]} ids={ids} todo={todo} className="mb-2 xl:sticky xl:top-6 xl:order-last xl:mb-0 xl:w-52 xl:shrink-0" />

        <div className="flex min-w-0 flex-1 flex-col md:max-w-(--container-text)">
          <ActionBar editor={editor} name={name || title} previewHref={previewHref} hideText={hideText} />

          <div ref={attention} tabIndex={-1} role="group" aria-label="What needs attention" className="mt-4 flex scroll-mt-4 flex-col gap-3">
            {session ? <SessionNotice stage={session} idleMinutes={idleMinutes} /> : null}
            {editor.unreadableDraft ? <LostDraftNotice what={what} everPublished={editor.everPublished} /> : null}
            {conflict ? <ConflictNotice what={what} conflict={conflict} dirty={dirty} busy={busy} href={href} onOpenTheirs={editor.openTheirs} onSaveMine={editor.saveMine} /> : null}
            {refusal ? <Refusal title={refusal.title} problems={refusal.problems} places={editor} /> : null}
            <Checklist editor={editor} />
          </div>

          {/* A new `turn` is a new document from the server: every part starts afresh with it. */}
          <div key={editor.turn} inert={editor.locked} className="mt-4">
            {children}
          </div>
          <HistoryList editor={editor} revisions={revisions} limit={revisionLimit} />

          {remove ? (
            <div className="mb-8">
              <ConfirmDialog
                trigger={
                  <Button variant="danger" size="sm" className="min-h-11" aria-disabled={busy || undefined} aria-busy={doing === "delete" || undefined}>
                    {doing === "delete" ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
                    Delete this {what}
                  </Button>
                }
                title={`Delete this ${what}${forGood ? " for good" : ""}?`}
                confirm={forGood ? "Delete for good" : `Delete the ${what}`}
                cancel="Keep it"
                danger
                blocked={busy}
                onConfirm={remove}
              >
                {deleteText}
              </ConfirmDialog>
            </div>
          ) : null}
        </div>
      </div>

      {/* Their version takes the place of what is unsaved, which the person has agreed to. */}
      <LeaveGuard active={dirty && doing !== "open"} />
    </div>
  );
}
