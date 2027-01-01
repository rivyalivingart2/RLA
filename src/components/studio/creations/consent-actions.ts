import { nouns } from "@/components/studio/content/content-doc";
import { recordActions } from "@/components/studio/content/record-actions";
import { rememberDeleted, type LeftPicture } from "@/components/studio/deleted-note";
import type { EditorActions } from "@/components/studio/editor/use-draft-editor";
import type { ConsentKind, RecordDocs } from "@/features/content/records";
import { deleteForGoodAction } from "@/features/content/studio-actions";
import { listHref } from "./consent-doc";

/**
 * What the editor of a creation or a testimonial asks the server to do. `left`
 * are the pictures that are used nowhere once it is deleted: the list names
 * them afterwards, and it says nothing of the customer.
 */
export function consentActions<K extends ConsentKind>(kind: K, record: { id: string; slug: string }, left: LeftPicture[]): EditorActions<RecordDocs[K]> {
  return {
    ...recordActions(kind, record),
    remove: async () => {
      try {
        return await deleteForGoodAction({ kind, id: record.id });
      } catch (opened) {
        // Once it is deleted the server opens the list, which says so.
        rememberDeleted(opened, listHref(kind), `a ${nouns[kind][0]}`, left);
        throw opened;
      }
    },
  };
}
