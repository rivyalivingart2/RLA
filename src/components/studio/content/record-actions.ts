import type { EditorActions } from "@/components/studio/editor/use-draft-editor";
import type { RecordDocs, StatusKind } from "@/features/content/records";
import { discardRecordDraftAction, publishRecordAction, restoreRecordAction, saveRecordDraftAction, setRecordStatusAction } from "@/features/content/studio-actions";

/** What the editor of a record with a status of its own asks the server to do. `slug` is its address as it stands on the website; a testimonial has none, so its id. */
export function recordActions<K extends StatusKind>(kind: K, { id, slug }: { id: string; slug: string }): EditorActions<RecordDocs[K]> {
  return {
    save: (input) => saveRecordDraftAction({ kind, id, ...input }),
    publish: (input) => publishRecordAction({ kind, id, ...input }),
    discard: (input) => discardRecordDraftAction({ kind, id, ...input }),
    restore: (input) => restoreRecordAction({ kind, id, ...input }),
    setStatus: (status) => {
      const form = new FormData();
      form.set("kind", kind);
      // "Show again" brings back what was published before. A draft that waits goes on waiting.
      form.set("status", status === "published" ? "shown" : status);
      form.set("slug", slug);
      return setRecordStatusAction(form);
    },
  };
}
