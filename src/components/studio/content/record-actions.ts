import type { EditorActions } from "@/components/studio/editor/use-draft-editor";
import type { ListedKind, RecordDocs } from "@/features/content/records";
import { discardRecordDraftAction, publishRecordAction, restoreRecordAction, saveRecordDraftAction, setRecordStatusAction } from "@/features/content/studio-actions";

/** What the editor of a page, an article or a question asks the server to do. `slug` is its address as it stands on the website. */
export function recordActions<K extends ListedKind>(kind: K, { id, slug }: { id: string; slug: string }): EditorActions<RecordDocs[K]> {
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
