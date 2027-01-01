/**
 * What every editor of Studio (products, pages, articles, questions, sections
 * of the home page) shares: a saved draft, the answer of a server action and a
 * line of the edit history. Nothing here needs the server.
 */

/** What a `draft` column holds: the unpublished document, who saved it and when (ISO time). */
export type DraftEnvelope<Doc> = { doc: Doc; savedBy: { id: string; name: string }; savedAt: string };

/**
 * What an editor gets back from a server action. `doc` comes with it when the
 * server now holds a document the editor does not have: after publishing,
 * discarding a draft and bringing back an earlier version.
 * `problems`: what stops it from being published, in plain English.
 * `conflict`: someone else saved first, so nothing was written. "Save mine
 * anyway" sends the version named there.
 * `loggedOut` comes with a refusal when the login has ended.
 */
export type EditorAnswer<Doc> =
  | { ok: true; version: number; message: string; doc?: Doc }
  | { ok: false; error: string; problems?: string[]; conflict?: { by: string; at: string; version: number }; loggedOut?: true };

/** One line of an edit history. `staffName` is empty for the version that was there before Studio kept any. */
export type RevisionRow = { id: string; createdAt: Date; staffName: string; changed: string[] };

/** What a line of the history keeps: the document as it was published, and which parts had changed. */
export type RevisionSnapshot<Doc> = { doc: Doc; changed: string[] };

/** Someone else saved first: the version now, and who saved last and when (ISO time). */
export type Conflict = { ok: false; reason: "conflict"; version: number; by: string; at: string };
export type SaveResult = { ok: true; version: number } | { ok: false; reason: "unknown" } | Conflict;

/** How many lines of history Studio shows. Older ones are kept, not deleted. */
export const revisionsShown = 20;
