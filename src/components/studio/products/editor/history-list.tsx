"use client";

import type { ProductStatus } from "@/db/schema";
import { ConfirmDialog } from "./confirm-dialog";
import type { EditorRevision } from "./editor-doc";
import { Hint, Section, smallButton } from "./editor-parts";

type HistoryListProps = {
  /** The id of the part's heading. */
  id: string;
  /** The latest published versions, newest first. */
  revisions: EditorRevision[];
  /** How many versions the page is given at most. */
  limit: number;
  status: ProductStatus;
  /** True when restoring would replace a saved draft or unsaved changes. */
  replaces: boolean;
  /** True while the page waits for the server: the buttons then do nothing. */
  busy: boolean;
  onRestore: (revision: EditorRevision) => void;
};

/** What one version changed, as a sentence. */
function changeOf(revision: EditorRevision): string {
  if (revision.changed.includes("Original")) return "The product as it was before it was first changed in Studio.";
  if (revision.changed.includes("First published")) return "First published.";
  return revision.changed.length > 0 ? `Changed: ${revision.changed.join(", ")}.` : "Published again with no change that visitors see.";
}

/**
 * The last part: the versions that were published, newest first, with who
 * published each and what changed. "Restore as draft" puts a version back as
 * the draft, after asking; nothing is published by it.
 */
export function HistoryList({ id, revisions, limit, status, replaces, busy, onRestore }: HistoryListProps) {
  return (
    <Section id={id} title="History" note="Every published version is kept. Restoring one makes it the draft: visitors see no change until it is published.">
      {revisions.length === 0 ? (
        <Hint>{status === "draft" ? "This product has not been published yet, so there are no earlier versions." : "No earlier versions yet. The first change published from Studio starts the history."}</Hint>
      ) : (
        <ol role="list">
          {revisions.map((revision, index) => (
            <li key={revision.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line py-3 first:pt-0">
              <div className="min-w-0">
                <p className="font-semibold">
                  {revision.when}
                  {revision.by ? <span className="font-normal text-muted"> by {revision.by}</span> : null}
                </p>
                <p className="text-(length:--text-small) text-muted wrap-anywhere">{changeOf(revision)}</p>
                {index === 0 && status !== "draft" ? <p className="text-(length:--text-small) text-muted">{status === "published" ? "This is the version on the website now." : "This is the latest published version. The product is hidden."}</p> : null}
              </div>
              <ConfirmDialog
                trigger={
                  <button type="button" aria-label={`Restore as draft: the version of ${revision.when}`} aria-disabled={busy || undefined} className={smallButton("outline")}>
                    Restore as draft
                  </button>
                }
                title="Restore this version as a draft?"
                confirm="Restore as draft"
                cancel={replaces ? "Keep what I have" : "Cancel"}
                blocked={busy}
                onConfirm={() => onRestore(revision)}
              >
                The version of {revision.when} becomes the draft. {replaces ? "It replaces the draft you have now, together with anything on this page that is not saved. " : ""}Visitors see no change until the draft is published.
              </ConfirmDialog>
            </li>
          ))}
        </ol>
      )}
      {revisions.length >= limit ? <Hint>These are the latest {limit} versions. Older ones are kept too.</Hint> : null}
    </Section>
  );
}
